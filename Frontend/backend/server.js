const express = require('express');
const mongoose = require('mongoose');
const path = require('path');
const cors = require('cors');
const bcrypt = require('bcryptjs'); 
const nodemailer = require('nodemailer');
const { GoogleGenerativeAI } = require("@google/generative-ai");

// --- 1. LOAD ENV IMMEDIATELY ---
// This ensures variables are available before any other code runs
require('dotenv').config({ path: path.join(__dirname, '.env') });

const app = express();

// --- 2. DATABASE CONNECTION ---
const mongoURI = process.env.MONGO_URI;

if (!mongoURI) {
    console.error("❌ ERROR: MONGO_URI is undefined. Check your .env file!");
} else {
    console.log("⏳ Attempting to connect to MongoDB...");
    mongoose.connect(mongoURI)
        .then(() => {
            console.log("------------------------------------");
            console.log("📦 DATABASE STATUS: MongoDB Connected!");
            console.log("------------------------------------");
        })
        .catch(err => {
            console.log("❌ DATABASE STATUS: Connection Failed");
            console.error("Reason:", err.message);
        });
}

// --- 3. DATABASE SCHEMA ---
const userSchema = new mongoose.Schema({
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    createdAt: { type: Date, default: Date.now },
    analysisHistory: [{
        score: Number,
        feedback: String,
        date: { type: Date, default: Date.now }
    }]
});

const User = mongoose.model('User', userSchema);

// --- 4. MIDDLEWARE ---
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../')));

// --- 5. CONFIGURATIONS ---
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS 
    }
});

let tempOTPS = {}; 

// --- 6. AUTHENTICATION ROUTES ---

// Login / Request OTP
app.post('/api/auth/login', async (req, res) => {
    const { email, password, isSignup } = req.body;

    try {
        if (!isSignup && password) {
            const user = await User.findOne({ email });
            if (!user) return res.status(401).json({ success: false, message: "User not found" });

            const isMatch = await bcrypt.compare(password, user.password);
            if (!isMatch) return res.status(401).json({ success: false, message: "Wrong password" });
        }

        const otp = Math.floor(100000 + Math.random() * 900000).toString();
        tempOTPS[email] = { otp, expires: Date.now() + 300000 };

        await transporter.sendMail({
            from: process.env.EMAIL_USER,
            to: email,
            subject: 'Verification Code - ResumeBuild AI',
            html: `<div style="font-family:sans-serif; padding:20px; border:1px solid #ddd;">
                    <h2>Code: <span style="color:#22c55e;">${otp}</span></h2>
                    <p>Valid for 5 minutes.</p>
                   </div>`
        });

        console.log(`✅ OTP sent to ${email}`);
        res.json({ success: true, message: "OTP sent!" });
    } catch (error) {
        res.status(500).json({ success: false, message: "Server error" });
    }
});

// Verify OTP
app.post('/api/auth/verify-otp', (req, res) => {
    const { email, otp } = req.body;
    const record = tempOTPS[email];

    if (record && record.otp === otp && Date.now() < record.expires) {
        res.json({ success: true, message: "Verified!" });
    } else {
        res.status(400).json({ success: false, message: "Invalid or expired OTP" });
    }
});

// Signup (Save to MongoDB)
app.post('/api/auth/signup', async (req, res) => {
    const { name, email, password } = req.body;
    try {
        const hashedPassword = await bcrypt.hash(password, 10);
        const newUser = new User({ name, email, password: hashedPassword });
        await newUser.save();
        console.log(`👤 New User: ${email}`);
        res.json({ success: true });
    } catch (error) {
        res.status(400).json({ success: false, message: "User already exists" });
    }
});

// Password Reset
app.post('/api/auth/reset-password', async (req, res) => {
    const { email, password } = req.body;
    try {
        const hashedPassword = await bcrypt.hash(password, 10);
        const user = await User.findOneAndUpdate({ email }, { password: hashedPassword });
        if (user) {
            delete tempOTPS[email];
            res.json({ success: true });
        } else {
            res.status(404).json({ success: false, message: "User not found" });
        }
    } catch (error) {
        res.status(500).json({ success: false });
    }
});

// --- 7. AI ROUTES ---

app.post('/analyze', async (req, res) => {
    const { resumeText, email } = req.body;
    try {
        const model = genAI.getGenerativeModel({ model: "gemini-2.0-flash" }); 
        const prompt = `Analyze this resume and return ONLY a JSON object with "score" (number) and "feedback" (string). Resume: ${resumeText}`;
        const result = await model.generateContent(prompt);
        const response = await result.response;
        const jsonMatch = response.text().match(/\{[\s\S]*\}/);
        const analysis = jsonMatch ? JSON.parse(jsonMatch[0]) : { error: "Invalid AI response" };

        if (email && analysis.score) {
            await User.findOneAndUpdate({ email }, { $push: { analysisHistory: analysis } });
        }
        res.json(analysis);
    } catch (error) {
        res.status(500).json({ score: 0, feedback: "AI Error" });
    }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`🚀 Server flying at http://localhost:${PORT}`));