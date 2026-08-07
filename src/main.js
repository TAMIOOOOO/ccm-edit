import "./style.css";

import * as pdfjsLib from "pdfjs-dist";
import workerSrc from "pdfjs-dist/build/pdf.worker.mjs?url";

import {
    PDFDocument,
    StandardFonts,
    rgb
} from "pdf-lib";
pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc;

import {
    extractPlannedIntervention,
    renderPlannedIntervention
} from "./plannedIntervention.js";

// Stores extracted pages
const extractedPages = [];

// Stores the Care Plan information.
// "Care Plan Updated" appears on every page of this report, so this is a
// LIST of occurrences (one per page it was found on), not a single value.
const documentData = {
    carePlan: {
        date: "",
        occurrences: []
    },

    plannedIntervention: [
    {
        page: 1,
        rows: [
            {
                condition: "Essential (primary) hypertension",
                symptom: "Numbness",
                intervention: "Encourage patients to monitor their blood pressure at home to track their progress.",
                responsible: "Self",
                outcome: "Improved current symptoms",
                timeframe: "4 weeks",
                prognosis: "Good"
            },
            {
                condition: "Hyperlipidemia",
                symptom: "Yellow discoloration (eyes/skin)",
                intervention: "Limiting refined carbohydrates and sugar.",
                responsible: "Self",
                outcome: "Improved cardiovascular health",
                timeframe: "4 weeks",
                prognosis: "Good"
            }
        ]
    }
]
};

// ---------------- UI ----------------

document.querySelector("#app").innerHTML = `
<header>
    <h2>PDF Editor</h2>
</header>

<div id="editorArea">

    <input
        type="file"
        id="pdfFile"
        accept="application/pdf">

    <button id="uploadBtn">
        Upload PDF
    </button>

    <hr>

    <div id="editorSection">
        <p>Care Plan Updated</p>

        <input
            id="careplanInput"
            type="text"
            placeholder="MM/DD/YYYY">

        <button id="careplanDate">
            Change Care Plan
        </button>
    </div>
    <div id="editorSection" class="card">

    <h3>Planned Intervention</h3>

    <div class="field">
        <label>Chronic Condition</label>

        <select id="chronicConditions"></select>
    </div>

    <div class="field">
        <label>Symptom</label>
        <textarea id="symptom" rows="2" readonly></textarea>
    </div>

    <div class="field">
        <label>Planned Intervention</label>
        <textarea id="intervention" rows="5" readonly></textarea>
    </div>

    <div class="grid">

        <div class="field">
            <label>Responsible</label>
            <input id="responsible" readonly>
        </div>

        <div class="field">
            <label>Time Frame</label>
            <input id="timeframe" readonly>
        </div>

    </div>

    <div class="field">
        <label>Desired Outcome</label>
        <textarea id="outcome" rows="2" readonly></textarea>
    </div>

    <div class="field">
        <label>Prognosis</label>
        <input id="prognosis" readonly>
    </div>
    <button id="applyPlannedInterventionBtn">
    Apply Planned Intervention
</button>

</div>

</div>

<main id="content">
    <div id="pdfContainer"></div>
</main>
`;

// ---------------- Elements ----------------

const uploadBtn = document.getElementById("uploadBtn");
const fileInput = document.getElementById("pdfFile");
const pdfContainer = document.getElementById("pdfContainer");

const careplanInput = document.getElementById("careplanInput");
const careplanBtn = document.getElementById("careplanDate");
const chronicConditions =
    document.getElementById("chronicConditions");

const symptom =
    document.getElementById("symptom");

const intervention =
    document.getElementById("intervention");

const responsible =
    document.getElementById("responsible");

const outcome =
    document.getElementById("outcome");

const timeframe =
    document.getElementById("timeframe");

const prognosis =
    document.getElementById("prognosis");

// ---------------- Change Date ----------------

careplanBtn.addEventListener("click", async () => {

    const newDate = careplanInput.value.trim();

    if (!newDate) {
        alert("Please enter a date.");
        return;
    }

    if (!documentData.carePlan.occurrences.length) {
        alert("No Care Plan date was found on the uploaded PDF, so there's nothing to replace. Upload a PDF first.");
        return;
    }

    documentData.carePlan.date = newDate;

    await replaceCarePlanDate();

});

const applyBtn = document.getElementById("applyPlannedInterventionBtn");

applyBtn.addEventListener("click", () => {

    const selectedCondition =
        document.getElementById("chronicConditions").value;

    // Find the chosen row
    const row = documentData.plannedIntervention[0].rows.find(r =>
        r.condition === selectedCondition
    );

    if (!row) {
        alert("Please select a condition.");
        return;
    }

    // Tell the renderer to draw ONLY this row
    documentData.plannedIntervention[0].rows = [row];

    alert("Planned intervention updated.");

});

// ---------------- Upload PDF ----------------

uploadBtn.addEventListener("click", async () => {

    if (!fileInput.files.length) {
        alert("Please choose a PDF.");
        return;
    }

    extractedPages.length = 0;
    pdfContainer.innerHTML = "";

    documentData.carePlan = {
    date: "",
    occurrences: []
    };

    

    const file = fileInput.files[0];
    const arrayBuffer = await file.arrayBuffer();

    const pdf = await pdfjsLib.getDocument({
        data: arrayBuffer
    }).promise;

    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {

        const page = await pdf.getPage(pageNumber);

        await renderPage(page);

    }

    console.log("Extracted Pages");
    console.log(extractedPages);

    console.log("Care Plan");
    console.log(documentData.carePlan);

});

// ---------------- Render Page ----------------

function loadConditions() {

    chronicConditions.innerHTML = "";

    const rows = documentData.plannedIntervention[0].rows;

    rows.forEach((row, index) => {

        const option = document.createElement("option");

        option.value = index;
        option.textContent = row.condition;

        chronicConditions.appendChild(option);

    });

    showCondition(0);

}

function showCondition(index) {

    const row =
        documentData.plannedIntervention[0].rows[index];

    symptom.value = row.symptom;
    intervention.value = row.intervention;
    responsible.value = row.responsible;
    outcome.value = row.outcome;
    timeframe.value = row.timeframe;
    prognosis.value = row.prognosis;

}
chronicConditions.addEventListener("change", () => {

    showCondition(chronicConditions.value);

});

async function renderPage(page) {

    const scale = 1.5;
    const viewport = page.getViewport({ scale });

    const pageDiv = document.createElement("div");
    pageDiv.className = "page";

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");

    canvas.width = viewport.width;
    canvas.height = viewport.height;

    pageDiv.appendChild(canvas);
    pdfContainer.appendChild(pageDiv);

    await page.render({
        canvasContext: ctx,
        viewport
    }).promise;

    const textContent = await page.getTextContent();

    const pageData = textContent.items.map(item => ({
        text: item.str,
        x: item.transform[4],
        y: item.transform[5],
        width: item.width,
        height: item.height,
        font: item.fontName
    }));
    const plannedRows = extractPlannedIntervention(pageData);

    if (plannedRows.length) {
        documentData.plannedIntervention.push({
            page: page.pageNumber,
            rows: plannedRows
        });

        console.log("Planned Intervention");
        console.log(plannedRows);
    }

    extractedPages.push({
        page: page.pageNumber,
        items: pageData
    });

    parsePage(page.pageNumber, pageData);

}

// ---------------- Parse PDF ----------------

function parsePage(pageNumber, items) {

    for (let i = 0; i < items.length; i++) {

        const item = items[i];

        // Look for either place the date shows up: the header field
        // ("Care Plan Updated:") and the summary box ("Care Plan Complete").
        const labels = ["Care Plan Updated", "Care Plan Complete", "Care plan updated"];
        const matchedLabel = labels.find(label => item.text.includes(label));

        if (matchedLabel) {

            console.log(`Label found: "${matchedLabel}" on page ${pageNumber}`);

            // Search forward until we find a valid date
            const dateItem = items.find(candidate =>
    /^\d{2}[/-]\d{2}[/-]\d{4}$/.test(candidate.text) &&
    candidate.x > item.x &&
    candidate.x < item.x + 120 &&      // adjust as needed
    Math.abs(candidate.y - item.y) < 3
);

if (dateItem) {
    documentData.carePlan.date = dateItem.text;

    documentData.carePlan.occurrences.push({
        page: pageNumber,
        x: dateItem.x,
        y: dateItem.y,
        width: dateItem.width,
        height: dateItem.height
    });

    careplanInput.value = dateItem.text;
}

        }

    }

}

async function replaceCarePlanDate() {
    console.log("replaceCarePlanDate()");
    if (!fileInput.files.length) {
        alert("Upload a PDF first.");
        return;
    }

    const file = fileInput.files[0];

    const bytes = await file.arrayBuffer();

    const pdfDoc = await PDFDocument.load(bytes);

    const pages = pdfDoc.getPages();

    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);

    // Replace every occurrence of the date, on every page it appears on.
    // ---------------- Planned Intervention ----------------

    for (const table of documentData.plannedIntervention) {

        const page = pages[table.page - 1];

        renderPlannedIntervention(
            page,
            table.rows,
            font
        );

    }

    const pdfBytes = await pdfDoc.save();

    const blob = new Blob([pdfBytes], {

        type: "application/pdf"

    });

    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");

    a.href = url;

    a.download = "edited.pdf";

    a.click();

    URL.revokeObjectURL(url);

}

loadConditions();