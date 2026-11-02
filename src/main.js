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


// =========================================================
// CHANGE CARE PLAN DATE
// =========================================================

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


        documentData
            .carePlan
            .date =
            newDate;


        await replaceCarePlanDate();
    }
);


// =========================================================
// CHANGE CONDITION
// =========================================================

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


// =========================================================
// UPLOAD PDF
// =========================================================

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


        extractedPages.length =
            0;


        resetPlannedIntervention();


        pdfContainer.innerHTML =
            "";


        documentData.carePlan = {

            date: "",

            occurrences: []
        };


        careplanInput.value =
            "";


        const file =
            fileInput.files[0];


        const arrayBuffer =
            await file.arrayBuffer();


        const pdf =
            await pdfjsLib
                .getDocument({
                    data:
                        arrayBuffer
                })
                .promise;


        for (
            let pageNumber = 1;
            pageNumber <=
            pdf.numPages;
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


// =========================================================
// CHANGE SYMPTOM
// =========================================================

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


// =========================================================
// CHANGE INTERVENTION
// =========================================================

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


// =========================================================
// RENDER PDF PAGE
// =========================================================

async function renderPage(
    page
) {

    const scale =
        1.5;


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


    /*
     * ------------------------------------------------------
     * Extract the ACTUAL PDF drawing borders.
     * ------------------------------------------------------
     */

    const pageBorders =
        await extractPageBorders(
            page
        );


    console.log(
        "Page",
        page.pageNumber,
        "borders:",
        pageBorders
    );


    /*
     * ------------------------------------------------------
     * Planned Intervention table extraction
     * ------------------------------------------------------
     */

    extractPlannedIntervention(
        pageData,
        page.pageNumber,
        pageBorders
    );


    /*
     * ------------------------------------------------------
     * Find headers using the actual borders
     * ------------------------------------------------------
     */

    const conditionHeader =
        findConditionHeader(
            pageData,
            pageBorders
        );


    const symptomHeader =
        findSymptomHeader(
            pageData,
            pageBorders
        );

        

    const interventionHeader =
        findInterventionHeader(
            pageData,
            pageBorders
        );


    /*
     * ------------------------------------------------------
     * CONDITION
     * ------------------------------------------------------
     */

    if (
        conditionHeader
    ) {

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


    /*
     * ------------------------------------------------------
     * INTERVENTION
     * ------------------------------------------------------
     */

    if (
        interventionHeader
    ) {

        const interventionItems =
            findInterventionText(
                pageData,
                interventionHeader
            );


        console.log(
            "Intervention header:",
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


    /*
     * ------------------------------------------------------
     * SYMPTOM
     * ------------------------------------------------------
     */

    if (
        symptomHeader
    ) {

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


    /*
     * ------------------------------------------------------
     * Save everything for later editing.
     * ------------------------------------------------------
     */

    extractedPages.push({

        page:
            page.pageNumber,

        items:
            pageData,

        borders:
            pageBorders,

        conditionHeader,

        symptomHeader,

        interventionHeader
    });


    parsePage(
        page.pageNumber,
        pageData
    );
}


// =========================================================
// EXTRACT PDF BORDERS
//
// Reads the PDF's actual drawing operators.
// =========================================================

async function extractPageBorders(
    page
) {

    const operatorList =
        await page.getOperatorList();


    const OPS =
        pdfjsLib.OPS;


    const horizontal = [];

    const vertical = [];


    let ctm = [
        1, 0,
        0, 1,
        0, 0
    ];


    const ctmStack = [];


    let currentPoint =
        null;


    let subPathStart =
        null;


    /*
     * ------------------------------------------------------
     * Add a line segment.
     * ------------------------------------------------------
     */

    function addSegment(
        x1,
        y1,
        x2,
        y2
    ) {

        const p1 =
            applyMatrix(
                ctm,
                x1,
                y1
            );


        const p2 =
            applyMatrix(
                ctm,
                x2,
                y2
            );


        const dx =
            Math.abs(
                p2.x -
                p1.x
            );


        const dy =
            Math.abs(
                p2.y -
                p1.y
            );


        /*
         * Horizontal line.
         */

        if (
            dy <= 1 &&
            dx >= 10
        ) {

            horizontal.push({

                xStart:
                    Math.min(
                        p1.x,
                        p2.x
                    ),

                xEnd:
                    Math.max(
                        p1.x,
                        p2.x
                    ),

                y:
                    (
                        p1.y +
                        p2.y
                    ) / 2
            });


            return;
        }


        /*
         * Vertical line.
         */

        if (
            dx <= 1 &&
            dy >= 10
        ) {

            vertical.push({

                x:
                    (
                        p1.x +
                        p2.x
                    ) / 2,

                yStart:
                    Math.min(
                        p1.y,
                        p2.y
                    ),

                yEnd:
                    Math.max(
                        p1.y,
                        p2.y
                    )
            });
        }
    }


    /*
     * ------------------------------------------------------
     * Process each PDF operator.
     * ------------------------------------------------------
     */

    for (
        let i = 0;
        i <
        operatorList.fnArray.length;
        i++
    ) {

        const fn =
            operatorList.fnArray[i];


        const args =
            operatorList.argsArray[i];


        /*
         * SAVE
         */

        if (
            fn === OPS.save
        ) {

            ctmStack.push(
                ctm.slice()
            );

            continue;
        }


        /*
         * RESTORE
         */

        if (
            fn === OPS.restore
        ) {

            if (
                ctmStack.length
            ) {

                ctm =
                    ctmStack.pop();
            }

            continue;
        }


        /*
         * TRANSFORM
         */

        if (
            fn === OPS.transform
        ) {

            if (
                Array.isArray(args) &&
                args.length >= 6
            ) {

                ctm =
                    multiplyMatrices(
                        ctm,
                        args
                    );
            }

            continue;
        }


        /*
         * CONSTRUCT PATH
         */

        if (
            fn ===
            OPS.constructPath
        ) {

            if (
                !args ||
                args.length < 2
            ) {

                continue;
            }


            const pathOps =
                args[0];


            const pathArgs =
                args[1];


            let argIndex =
                0;


            for (
                const pathOp
                of pathOps
            ) {

                /*
                 * RECTANGLE
                 */

                if (
                    pathOp ===
                    OPS.rectangle
                ) {

                    const x =
                        pathArgs[
                            argIndex++
                        ];


                    const y =
                        pathArgs[
                            argIndex++
                        ];


                    const width =
                        pathArgs[
                            argIndex++
                        ];


                    const height =
                        pathArgs[
                            argIndex++
                        ];


                    const p1 =
                        applyMatrix(
                            ctm,
                            x,
                            y
                        );


                    const p2 =
                        applyMatrix(
                            ctm,
                            x + width,
                            y
                        );


                    const p3 =
                        applyMatrix(
                            ctm,
                            x + width,
                            y + height
                        );


                    const p4 =
                        applyMatrix(
                            ctm,
                            x,
                            y + height
                        );


                    addSegment(
                        p1.x,
                        p1.y,
                        p2.x,
                        p2.y
                    );


                    addSegment(
                        p2.x,
                        p2.y,
                        p3.x,
                        p3.y
                    );


                    addSegment(
                        p3.x,
                        p3.y,
                        p4.x,
                        p4.y
                    );


                    addSegment(
                        p4.x,
                        p4.y,
                        p1.x,
                        p1.y
                    );


                    currentPoint =
                        {
                            x:
                                x,

                            y:
                                y
                        };


                    subPathStart =
                        {
                            x:
                                x,

                            y:
                                y
                        };


                    continue;
                }


                /*
                 * MOVE TO
                 */

                if (
                    pathOp ===
                    OPS.moveTo
                ) {

                    const x =
                        pathArgs[
                            argIndex++
                        ];


                    const y =
                        pathArgs[
                            argIndex++
                        ];


                    currentPoint =
                        {
                            x,
                            y
                        };


                    subPathStart =
                        {
                            x,
                            y
                        };


                    continue;
                }


                /*
                 * LINE TO
                 */

                if (
                    pathOp ===
                    OPS.lineTo
                ) {

                    const x =
                        pathArgs[
                            argIndex++
                        ];


                    const y =
                        pathArgs[
                            argIndex++
                        ];


                    if (
                        currentPoint
                    ) {

                        addSegment(
                            currentPoint.x,
                            currentPoint.y,
                            x,
                            y
                        );
                    }


                    currentPoint =
                        {
                            x,
                            y
                        };


                    continue;
                }


                /*
                 * CURVE TO
                 */

                if (
                    pathOp ===
                    OPS.curveTo
                ) {

                    argIndex += 4;


                    const x =
                        pathArgs[
                            argIndex++
                        ];


                    const y =
                        pathArgs[
                            argIndex++
                        ];


                    currentPoint =
                        {
                            x,
                            y
                        };


                    continue;
                }


                /*
                 * CURVE TO 2
                 */

                if (
                    pathOp ===
                    OPS.curveTo2
                ) {

                    argIndex += 2;


                    const x =
                        pathArgs[
                            argIndex++
                        ];


                    const y =
                        pathArgs[
                            argIndex++
                        ];


                    currentPoint =
                        {
                            x,
                            y
                        };


                    continue;
                }


                /*
                 * CURVE TO 3
                 */

                if (
                    pathOp ===
                    OPS.curveTo3
                ) {

                    argIndex += 2;


                    const x =
                        pathArgs[
                            argIndex++
                        ];


                    const y =
                        pathArgs[
                            argIndex++
                        ];


                    currentPoint =
                        {
                            x,
                            y
                        };


                    continue;
                }


                /*
                 * CLOSE PATH
                 */

                if (
                    pathOp ===
                    OPS.closePath
                ) {

                    if (
                        currentPoint &&
                        subPathStart
                    ) {

                        addSegment(
                            currentPoint.x,
                            currentPoint.y,
                            subPathStart.x,
                            subPathStart.y
                        );
                    }


                    currentPoint =
                        subPathStart
                            ? {
                                ...subPathStart
                            }
                            : null;


                    continue;
                }
            }


            continue;
        }


        /*
         * --------------------------------------------------
         * Some PDFs may expose rectangle directly.
         * --------------------------------------------------
         */

        const rectangleOp =
            OPS.rectangle ??
            OPS.rect;


        if (
            rectangleOp !== undefined &&
            fn === rectangleOp &&
            Array.isArray(args)
        ) {

            if (
                args.length >= 4
            ) {

                const x =
                    args[0];


                const y =
                    args[1];


                const width =
                    args[2];


                const height =
                    args[3];


                const p1 =
                    applyMatrix(
                        ctm,
                        x,
                        y
                    );


                const p2 =
                    applyMatrix(
                        ctm,
                        x + width,
                        y
                    );


                const p3 =
                    applyMatrix(
                        ctm,
                        x + width,
                        y + height
                    );


                const p4 =
                    applyMatrix(
                        ctm,
                        x,
                        y + height
                    );


                addSegment(
                    p1.x,
                    p1.y,
                    p2.x,
                    p2.y
                );


                addSegment(
                    p2.x,
                    p2.y,
                    p3.x,
                    p3.y
                );


                addSegment(
                    p3.x,
                    p3.y,
                    p4.x,
                    p4.y
                );


                addSegment(
                    p4.x,
                    p4.y,
                    p1.x,
                    p1.y
                );
            }
        }
    }


    return {

        horizontal:
            mergeHorizontalBorders(
                horizontal
            ),

        vertical:
            mergeVerticalBorders(
                vertical
            )
    };
}


// =========================================================
// MATRIX HELPERS
// =========================================================

function applyMatrix(
    matrix,
    x,
    y
) {

    return {

        x:
            matrix[0] * x +
            matrix[2] * y +
            matrix[4],

        y:
            matrix[1] * x +
            matrix[3] * y +
            matrix[5]
    };
}


function multiplyMatrices(
    m1,
    m2
) {

    return [

        m1[0] * m2[0] +
        m1[2] * m2[1],

        m1[1] * m2[0] +
        m1[3] * m2[1],

        m1[0] * m2[2] +
        m1[2] * m2[3],

        m1[1] * m2[2] +
        m1[3] * m2[3],

        m1[0] * m2[4] +
        m1[2] * m2[5] +
        m1[4],

        m1[1] * m2[4] +
        m1[3] * m2[5] +
        m1[5]
    ];
}


// =========================================================
// MERGE HORIZONTAL BORDERS
// =========================================================

function mergeHorizontalBorders(
    lines
) {

    const filtered =
        lines.filter(
            line =>
                (
                    line.xEnd -
                    line.xStart
                ) >= 25
        );


    filtered.sort(
        (a, b) => {

            if (
                Math.abs(
                    a.y - b.y
                ) <= 1
            ) {

                return (
                    a.xStart -
                    b.xStart
                );
            }


            return b.y - a.y;
        }
    );


    const merged = [];


    for (
        const line
        of filtered
    ) {

        const existing =
            merged.find(
                item =>
                    Math.abs(
                        item.y -
                        line.y
                    ) <= 1 &&
                    line.xStart <=
                        item.xEnd + 2 &&
                    line.xEnd >=
                        item.xStart - 2
            );


        if (
            existing
        ) {

            existing.xStart =
                Math.min(
                    existing.xStart,
                    line.xStart
                );


            existing.xEnd =
                Math.max(
                    existing.xEnd,
                    line.xEnd
                );

        } else {

            merged.push({

                xStart:
                    line.xStart,

                xEnd:
                    line.xEnd,

                y:
                    line.y
            });
        }
    }


    return merged;
}


// =========================================================
// MERGE VERTICAL BORDERS
// =========================================================

function mergeVerticalBorders(
    lines
) {

    const filtered =
        lines.filter(
            line =>
                (
                    line.yEnd -
                    line.yStart
                ) >= 20
        );


    filtered.sort(
        (a, b) => {

            if (
                Math.abs(
                    a.x - b.x
                ) <= 1
            ) {

                return (
                    b.yEnd -
                    a.yEnd
                );
            }


            return a.x - b.x;
        }
    );


    const merged = [];


    for (
        const line
        of filtered
    ) {

        const existing =
            merged.find(
                item =>
                    Math.abs(
                        item.x -
                        line.x
                    ) <= 1 &&
                    line.yStart <=
                        item.yEnd + 2 &&
                    line.yEnd >=
                        item.yStart - 2
            );


        if (
            existing
        ) {

            existing.yStart =
                Math.min(
                    existing.yStart,
                    line.yStart
                );


            existing.yEnd =
                Math.max(
                    existing.yEnd,
                    line.yEnd
                );

        } else {

            merged.push({

                x:
                    line.x,

                yStart:
                    line.yStart,

                yEnd:
                    line.yEnd
            });
        }
    }


    return merged;
}


// =========================================================
// PARSE CARE PLAN DATE
// =========================================================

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


// =========================================================
// REPLACE CARE PLAN DATE
// =========================================================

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
                occurrence.width +
                10,

            height:
                fontSize,

            color:
                rgb(1, 0, 0)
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


// =========================================================
// CHANGE CONDITION
// =========================================================

async function changeConditionUnderline() {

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


    const conditionItems =
        findConditionText(
            headerPage.items,
            conditionHeader
        );


    if (
        !conditionItems.length
    ) {

        alert(
            "The Condition text underneath the header could not be detected."
        );

        return;
    }


    const currentCondition =
        getConditionText(
            headerPage.items,
            conditionHeader
        );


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


    if (
        !trimmedCondition
    ) {

        alert(
            "Please enter a Condition."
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


    await downloadPdf(
        pdfDoc,
        "condition-edited.pdf"
    );
}


// =========================================================
// CHANGE SYMPTOM
// =========================================================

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


    if (
        !symptomItems.length
    ) {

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


    if (
        !trimmedSymptom
    ) {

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


// =========================================================
// CHANGE INTERVENTION
// =========================================================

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


    if (
        !interventionItems.length
    ) {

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


    console.log(
        "Current Planned Intervention:",
        currentIntervention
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


    if (
        !trimmedIntervention
    ) {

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


// =========================================================
// DOWNLOAD PDF
// =========================================================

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