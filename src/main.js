import "./style.css";

import * as pdfjsLib from "pdfjs-dist";
import workerSrc from "pdfjs-dist/build/pdf.worker.mjs?url";

import {
    PDFDocument,
    StandardFonts,
    rgb
} from "pdf-lib";

import {
    extractPlannedIntervention,
    resetPlannedIntervention,
    findConditionHeader,
    findSymptomHeader,
    findInterventionHeader
} from "./plannedIntervention.js";

import {
    findConditionText,
    getConditionText,
    replaceConditionText,
    findSymptomText,
    getSymptomText,
    replaceSymptomText,
    findInterventionText,
    getInterventionText,
    replaceInterventionText
} from "./interventionRow.js";

pdfjsLib.GlobalWorkerOptions.workerSrc =
    workerSrc;


const extractedPages = [];


const documentData = {
    carePlan: {
        date: "",
        occurrences: []
    }
};


document.querySelector("#app").innerHTML = `

<h3>PDF EDITOR</h3>


<div id="editorArea">

    <input
        type="file"
        id="pdfFile"
        accept="application/pdf"
    >

    <button id="uploadBtn">
        Upload PDF
    </button>

    <hr>

    <div id="editorSection">

        <p>Care Plan Updated</p>

        <input
            id="careplanInput"
            type="text"
            placeholder="MM/DD/YYYY"
        >

        <button id="careplanDate">
            Change Care Plan
        </button>

        <hr>

        <p>Condition Header</p>

        <button id="conditionUnderline">
            Change Condition Underline
        </button>

        <hr>

        <p>Symptom Header</p>

        <button id="symptomButton">
            Change Symptom
        </button>

        <hr>

        <p>Planned Intervention Header</p>

        <button id="interventionButton">
            Change Intervention
        </button>

    </div>

</div>


<main id="content">

    <div id="pdfContainer"></div>

</main>

`;


const uploadBtn =
    document.getElementById(
        "uploadBtn"
    );


const fileInput =
    document.getElementById(
        "pdfFile"
    );


const pdfContainer =
    document.getElementById(
        "pdfContainer"
    );


const careplanInput =
    document.getElementById(
        "careplanInput"
    );


const careplanBtn =
    document.getElementById(
        "careplanDate"
    );


const conditionUnderlineBtn =
    document.getElementById(
        "conditionUnderline"
    );


const symptomBtn =
    document.getElementById(
        "symptomButton"
    );


const interventionBtn =
    document.getElementById(
        "interventionButton"
    );


// ---------------------------------------------------------
// Change Care Plan date
// ---------------------------------------------------------

careplanBtn.addEventListener(
    "click",
    async () => {

        const newDate =
            careplanInput.value.trim();


        if (!newDate) {

            alert(
                "Please enter a date."
            );

            return;
        }


        if (
            !documentData
                .carePlan
                .occurrences
                .length
        ) {

            alert(
                "Upload a PDF first."
            );

            return;
        }


        documentData.carePlan.date =
            newDate;


        await replaceCarePlanDate();
    }
);


// ---------------------------------------------------------
// Change Condition
// ---------------------------------------------------------

conditionUnderlineBtn.addEventListener(
    "click",
    async () => {

        if (
            !fileInput.files.length
        ) {

            alert(
                "Upload a PDF first."
            );

            return;
        }


        await changeConditionUnderline();
    }
);


// ---------------------------------------------------------
// Upload PDF
// ---------------------------------------------------------

uploadBtn.addEventListener(
    "click",
    async () => {

        if (
            !fileInput.files.length
        ) {

            alert(
                "Please choose a PDF."
            );

            return;
        }


        extractedPages.length = 0;


        resetPlannedIntervention();


        pdfContainer.innerHTML = "";


        documentData.carePlan = {
            date: "",
            occurrences: []
        };


        careplanInput.value = "";


        const file =
            fileInput.files[0];


        const arrayBuffer =
            await file.arrayBuffer();


        const pdf =
            await pdfjsLib
                .getDocument({
                    data: arrayBuffer
                })
                .promise;


        for (
            let pageNumber = 1;
            pageNumber <= pdf.numPages;
            pageNumber++
        ) {

            const page =
                await pdf.getPage(
                    pageNumber
                );


            await renderPage(
                page
            );
        }
    }
);


symptomBtn.addEventListener(
    "click",
    async () => {

        if (
            !fileInput.files.length
        ) {

            alert(
                "Upload a PDF first."
            );

            return;
        }


        await changeSymptomText();
    }
);


interventionBtn.addEventListener(
    "click",
    async () => {

        if (
            !fileInput.files.length
        ) {

            alert(
                "Upload a PDF first."
            );

            return;
        }


        await changeInterventionText();
    }
);


// ---------------------------------------------------------
// Render PDF page
// ---------------------------------------------------------

async function renderPage(
    page
) {

    const scale = 1.5;


    const viewport =
        page.getViewport({
            scale
        });


    const pageDiv =
        document.createElement(
            "div"
        );


    pageDiv.className =
        "page";


    const canvas =
        document.createElement(
            "canvas"
        );


    const ctx =
        canvas.getContext(
            "2d"
        );


    canvas.width =
        viewport.width;


    canvas.height =
        viewport.height;


    pageDiv.appendChild(
        canvas
    );


    pdfContainer.appendChild(
        pageDiv
    );


    await page.render({

        canvasContext:
            ctx,

        viewport

    }).promise;


    const textContent =
        await page.getTextContent();


    const pageData =
        textContent.items.map(
            item => ({

                text:
                    item.str,

                x:
                    item.transform[4],

                y:
                    item.transform[5],

                width:
                    item.width,

                height:
                    item.height,

                font:
                    item.fontName

            })
        );


    extractPlannedIntervention(
        pageData,
        page.pageNumber
    );


    const conditionHeader =
        findConditionHeader(
            pageData
        );


    const symptomHeader =
        findSymptomHeader(
            pageData
        );


    const interventionHeader =
        findInterventionHeader(
            pageData
        );


    if (conditionHeader) {

        const conditionItems =
            findConditionText(
                pageData,
                conditionHeader
            );


        console.log(
            "Condition text:",
            getConditionText(
                pageData,
                conditionHeader
            )
        );


        console.log(
            "Condition items:",
            conditionItems
        );
    }


    if (interventionHeader) {

        const interventionItems =
            findInterventionText(
                pageData,
                interventionHeader
            );


        console.log(
            "Intervention text:",
            getInterventionText(
                pageData,
                interventionHeader
            )
        );


        console.log(
            "Intervention items:",
            interventionItems
        );
    }


    if (symptomHeader) {

        const symptomItems =
            findSymptomText(
                pageData,
                symptomHeader
            );


        console.log(
            "Symptom text:",
            getSymptomText(
                pageData,
                symptomHeader
            )
        );


        console.log(
            "Symptom items:",
            symptomItems
        );
    }


    extractedPages.push({

        page:
            page.pageNumber,

        items:
            pageData,

        conditionHeader,

        symptomHeader,

        interventionHeader

    });


    parsePage(
        page.pageNumber,
        pageData
    );
}


// ---------------------------------------------------------
// Parse Care Plan date
// ---------------------------------------------------------

function parsePage(
    pageNumber,
    items
) {

    const labels = [

        "Care Plan Updated",

        "Care Plan Complete"

    ];


    for (
        let i = 0;
        i < items.length;
        i++
    ) {

        const item =
            items[i];


        const matchedLabel =
            labels.find(
                label =>
                    item.text.includes(
                        label
                    )
            );


        if (!matchedLabel) {
            continue;
        }


        for (
            let j = i + 1;
            j < items.length;
            j++
        ) {

            const candidate =
                items[j]
                    .text
                    .trim();


            if (!candidate) {
                continue;
            }


            if (
                /^\d{2}[/-]\d{2}[/-]\d{4}$/
                    .test(candidate)
            ) {

                documentData
                    .carePlan
                    .date =
                    candidate;


                documentData
                    .carePlan
                    .occurrences
                    .push({

                        page:
                            pageNumber,

                        x:
                            items[j].x,

                        y:
                            items[j].y,

                        width:
                            items[j].width,

                        height:
                            items[j].height

                    });


                careplanInput.value =
                    candidate;


                break;
            }
        }
    }
}


// ---------------------------------------------------------
// Replace Care Plan date
// ---------------------------------------------------------

async function replaceCarePlanDate() {

    if (
        !fileInput.files.length
    ) {

        alert(
            "Upload a PDF first."
        );

        return;
    }


    const file =
        fileInput.files[0];


    const bytes =
        await file.arrayBuffer();


    const pdfDoc =
        await PDFDocument.load(
            bytes
        );


    const pages =
        pdfDoc.getPages();


    const font =
        await pdfDoc.embedFont(
            StandardFonts.Helvetica
        );


    for (
        const occurrence
        of documentData
            .carePlan
            .occurrences
    ) {

        const page =
            pages[
                occurrence.page - 1
            ];


        if (!page) {
            continue;
        }


        const fontSize =
            occurrence.height ||
            9;


        const x =
            occurrence.x;


        const y =
            occurrence.y;


        page.drawRectangle({

            x:
                x - 1,

            y:
                y - 1.5,

            width:
                occurrence.width + 10,

            height:
                fontSize,

            color:
                rgb(1, 0, 0),

        });


        page.drawText(
            documentData
                .carePlan
                .date,
            {

                x,

                y,

                size:
                    fontSize,

                font,

                color:
                    rgb(0, 0, 0)

            }
        );
    }


    await downloadPdf(
        pdfDoc,
        "edited-care-plan.pdf"
    );
}


// ---------------------------------------------------------
// Change Condition text
// ---------------------------------------------------------

async function changeConditionUnderline() {

    if (
        !extractedPages.length
    ) {

        alert(
            "Upload a PDF first."
        );

        return;
    }


    /*
     * Find the page containing
     * the Condition header.
     */

    const headerPage =
        extractedPages.find(
            page =>
                page.conditionHeader
        );


    if (!headerPage) {

        alert(
            "The Condition header could not be detected."
        );

        return;
    }


    const conditionHeader =
        headerPage.conditionHeader;


    /*
     * Find the text underneath
     * the Condition header.
     */

    const conditionItems =
        findConditionText(
            headerPage.items,
            conditionHeader
        );


    if (!conditionItems.length) {

        alert(
            "The Condition text underneath the header could not be detected."
        );

        return;
    }


    /*
     * Get the existing condition.
     */

    const currentCondition =
        getConditionText(
            headerPage.items,
            conditionHeader
        );


    /*
     * Ask what the new condition
     * should be.
     */

    const newCondition =
        prompt(
            "Enter the new Condition:",
            currentCondition
        );


    if (
        newCondition === null
    ) {
        return;
    }


    const trimmedCondition =
        newCondition.trim();


    if (!trimmedCondition) {

        alert(
            "Please enter a Condition."
        );

        return;
    }


    /*
     * Load the original PDF.
     */

    const file =
        fileInput.files[0];


    const bytes =
        await file.arrayBuffer();


    const pdfDoc =
        await PDFDocument.load(
            bytes
        );


    const pages =
        pdfDoc.getPages();


    const page =
        pages[
            headerPage.page - 1
        ];


    if (!page) {

        alert(
            "The PDF page could not be found."
        );

        return;
    }


    /*
     * Replace the Condition text.
     */

    const changed =
        await replaceConditionText(

            pdfDoc,

            page,

            headerPage.items,

            conditionHeader,

            trimmedCondition

        );


    if (!changed) {
        return;
    }


    /*
     * Download the edited PDF.
     */

    await downloadPdf(
        pdfDoc,
        "condition-edited.pdf"
    );
}


// ---------------------------------------------------------
// Change Symptom text
// ---------------------------------------------------------

async function changeSymptomText() {

    if (
        !extractedPages.length
    ) {

        alert(
            "Upload a PDF first."
        );

        return;
    }


    const headerPage =
        extractedPages.find(
            page =>
                page.symptomHeader
        );


    if (!headerPage) {

        alert(
            "The Symptom header could not be detected."
        );

        return;
    }


    const symptomHeader =
        headerPage.symptomHeader;


    const symptomItems =
        findSymptomText(
            headerPage.items,
            symptomHeader
        );


    if (!symptomItems.length) {

        alert(
            "The Symptom text underneath the header could not be detected."
        );

        return;
    }


    const currentSymptom =
        getSymptomText(
            headerPage.items,
            symptomHeader
        );


    const newSymptom =
        prompt(
            "Enter the new Symptom:",
            currentSymptom
        );


    if (
        newSymptom === null
    ) {
        return;
    }


    const trimmedSymptom =
        newSymptom.trim();


    if (!trimmedSymptom) {

        alert(
            "Please enter a Symptom."
        );

        return;
    }


    const file =
        fileInput.files[0];


    const bytes =
        await file.arrayBuffer();


    const pdfDoc =
        await PDFDocument.load(
            bytes
        );


    const pages =
        pdfDoc.getPages();


    const page =
        pages[
            headerPage.page - 1
        ];


    if (!page) {

        alert(
            "The PDF page could not be found."
        );

        return;
    }


    const changed =
        await replaceSymptomText(
            pdfDoc,
            page,
            headerPage.items,
            symptomHeader,
            trimmedSymptom
        );


    if (!changed) {
        return;
    }


    await downloadPdf(
        pdfDoc,
        "symptom-edited.pdf"
    );
}


// ---------------------------------------------------------
// Change Intervention text
// ---------------------------------------------------------

async function changeInterventionText() {

    if (
        !extractedPages.length
    ) {

        alert(
            "Upload a PDF first."
        );

        return;
    }


    const headerPage =
        extractedPages.find(
            page =>
                page.interventionHeader
        );


    if (!headerPage) {

        alert(
            "The Planned Intervention header could not be detected."
        );

        return;
    }


    const interventionHeader =
        headerPage.interventionHeader;


    const interventionItems =
        findInterventionText(
            headerPage.items,
            interventionHeader
        );


    if (!interventionItems.length) {

        alert(
            "The Planned Intervention text underneath the header could not be detected."
        );

        return;
    }


    const currentIntervention =
        getInterventionText(
            headerPage.items,
            interventionHeader
        );


    const newIntervention =
        prompt(
            "Enter the new Planned Intervention:",
            currentIntervention
        );


    if (
        newIntervention === null
    ) {
        return;
    }


    const trimmedIntervention =
        newIntervention.trim();


    if (!trimmedIntervention) {

        alert(
            "Please enter a Planned Intervention."
        );

        return;
    }


    const file =
        fileInput.files[0];


    const bytes =
        await file.arrayBuffer();


    const pdfDoc =
        await PDFDocument.load(
            bytes
        );


    const pages =
        pdfDoc.getPages();


    const page =
        pages[
            headerPage.page - 1
        ];


    if (!page) {

        alert(
            "The PDF page could not be found."
        );

        return;
    }


    const changed =
        await replaceInterventionText(
            pdfDoc,
            page,
            headerPage.items,
            interventionHeader,
            trimmedIntervention
        );


    if (!changed) {
        return;
    }


    await downloadPdf(
        pdfDoc,
        "intervention-edited.pdf"
    );
}


// ---------------------------------------------------------
// Download PDF
// ---------------------------------------------------------

async function downloadPdf(
    pdfDoc,
    filename
) {

    const pdfBytes =
        await pdfDoc.save();


    const blob =
        new Blob(
            [pdfBytes],
            {
                type:
                    "application/pdf"
            }
        );


    const url =
        URL.createObjectURL(
            blob
        );


    const a =
        document.createElement(
            "a"
        );


    a.href =
        url;


    a.download =
        filename;


    document.body.appendChild(
        a
    );


    a.click();


    a.remove();


    setTimeout(
        () =>
            URL.revokeObjectURL(
                url
            ),
        1000
    );
}