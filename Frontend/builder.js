// --- 1. Live Preview Logic ---
// This function maps the input data to the hidden resume paper
function updatePreview() {
    const fieldMap = {
        'fullName': 'p-name',
        'professionalSummary': 'p-summary',
        'skillsInput': 'p-skills',
        'projectInput': 'p-projects',
        'expInput': 'p-exp',
        'eduInput': 'p-edu'
    };

    for (let [inputId, previewId] of Object.entries(fieldMap)) {
        const input = document.getElementById(inputId);
        const preview = document.getElementById(previewId);
        if (input && preview) {
            // Use innerText to preserve line breaks from textareas
            preview.innerText = input.value || (inputId === 'fullName' ? "YOUR NAME" : "");
        }
    }

    // Handle Contact Info
    const email = document.getElementById('userEmail').value || "email@example.com";
    const phone = document.getElementById('userPhone').value || "+91 0000000000";
    const loc = document.getElementById('location').value || "Location";
    
    const contactPreview = document.getElementById('p-contact');
    if (contactPreview) {
        contactPreview.innerText = `${email} | ${phone} | ${loc}`;
    }
}

// --- 2. PDF Export (The Bulletproof Fix) ---
async function downloadPDF() {
    const element = document.getElementById('resume-paper');
    const container = document.getElementById('preview-container');

    // STEP 1: FORCE RENDER
    // We move the resume into the visible area but hide it behind the dashboard.
    // This allows the browser to actually "calculate" the text height and width.
    container.style.left = "0";
    container.style.opacity = "1";
    container.style.zIndex = "-9999"; 
    container.style.position = "fixed";
    container.style.display = "block";

    // STEP 2: THE MAGIC DELAY
    // We wait 150ms. This is the critical fix. It gives the browser 
    // enough time to draw the text so the PDF isn't blank.
    await new Promise(resolve => setTimeout(resolve, 150));

    const opt = {
        margin: 0,
        filename: 'Professional_Resume.pdf',
        image: { type: 'jpeg', quality: 1 },
        html2canvas: { 
            scale: 2, 
            useCORS: true, 
            logging: false,
            letterRendering: true 
        },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
    };

    // STEP 3: GENERATE AND SAVE
    try {
        await html2pdf().set(opt).from(element).save();
    } catch (error) {
        console.error("PDF Generation failed:", error);
        alert("Error generating PDF. Check console.");
    } finally {
        // STEP 4: HIDE AGAIN
        // Once the download starts, we push it back off-screen.
        container.style.left = "-10000px";
        container.style.position = "absolute";
        container.style.opacity = "0";
    }
}

// --- 3. AI Magic (Optional) ---
async function generateSummary() {
    const name = document.getElementById('fullName').value;
    const summaryArea = document.getElementById('professionalSummary');
    if (!name) { alert("Please enter your name first!"); return; }

    try {
        const response = await fetch('/api/generate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ prompt: `Professional summary for ${name}` })
        });
        const data = await response.json();
        if (data.result) {
            summaryArea.value = data.result;
            updatePreview();
        }
    } catch (e) { 
        console.error("AI Error:", e);
    }
}

// Ensure things sync on load
document.addEventListener('DOMContentLoaded', updatePreview);