// interventionRow.js

import {
    StandardFonts,
    rgb
} from "pdf-lib";


// ---------------------------------------------------------
// Find the text inside the bordered cell underneath a header
// ---------------------------------------------------------

function findTextBelowHeader(
    pageItems,
    header
) {

    if (!header) {
        return [];
    }


    const headerX =
        header.xStart ??
        header.x ??
        0;


    const headerRight =
        header.xEnd ??
        (
            headerX +
            (
                header.cellWidth ||
                header.width ||
                148
            )
        );


    /*
     * ------------------------------------------------------
     * BORDER-BASED MODE
     * ------------------------------------------------------
     *
     * The border is the defining factor.
     */

    if (
        header.bodyTopY !== null &&
        header.bodyTopY !== undefined &&
        header.bodyBottomY !== null &&
        header.bodyBottomY !== undefined
    ) {

        const topBorder =
            header.bodyTopY;


        const bottomBorder =
            header.bodyBottomY;


        const candidates =
            pageItems.filter(
                item => {

                    const itemX =
                        item.x || 0;


                    const itemWidth =
                        item.width || 0;


                    const itemRight =
                        itemX +
                        itemWidth;


                    const itemY =
                        item.y || 0;


                    const itemTop =
                        itemY +
                        (
                            item.height ||
                            0
                        );


                    const overlapsColumn =
                        itemRight >
                        headerX &&
                        itemX <
                        headerRight;


                    /*
                     * Text must be below the top border.
                     */

                    const belowTopBorder =
                        itemY <
                        topBorder + 2;


                    /*
                     * Text must remain above the
                     * bottom border.
                     */

                    const aboveBottomBorder =
                        itemTop >
                        bottomBorder - 2;


                    const hasText =
                        item.text &&
                        item.text.trim();


                    return (
                        overlapsColumn &&
                        belowTopBorder &&
                        aboveBottomBorder &&
                        hasText
                    );
                }
            );


        /*
         * Sort from top to bottom.
         */

        candidates.sort(
            (a, b) =>
                b.y - a.y
        );


        return candidates;
    }


    // -----------------------------------------------------
    // FALLBACK
    //
    // Used only if the PDF does not expose usable
    // borders for this cell.
    // -----------------------------------------------------

    const headerXFallback =
        header.x || 0;


    const headerYFallback =
        header.y || 0;


    const columnWidth =
        header.cellWidth ||
        header.width ||
        (
            header.xEnd -
            header.xStart
        ) ||
        148;


    const headerBottom =
        headerYFallback - 5;


    const candidates =
        pageItems.filter(
            item => {

                const itemX =
                    item.x || 0;


                const itemY =
                    item.y || 0;


                const itemRight =
                    itemX +
                    (
                        item.width ||
                        0
                    );


                const columnRight =
                    headerXFallback +
                    columnWidth;


                const isBelowHeader =
                    itemY <
                    headerBottom;


                const overlapsColumn =
                    itemRight >
                    headerXFallback &&
                    itemX <
                    columnRight;


                const hasText =
                    item.text &&
                    item.text.trim();


                return (
                    isBelowHeader &&
                    overlapsColumn &&
                    hasText
                );
            }
        );


    candidates.sort(
        (a, b) =>
            b.y - a.y
    );


    /*
     * Fallback only:
     * retain the original vertical-gap behavior.
     */

    if (
        !candidates.length
    ) {

        return [];
    }


    const result = [];


    let previousY =
        candidates[0].y;


    for (
        const item
        of candidates
    ) {

        const verticalGap =
            previousY -
            item.y;


        if (
            result.length > 0 &&
            verticalGap > 25
        ) {

            break;
        }


        result.push(
            item
        );


        previousY =
            item.y;
    }


    return result;
}


// ---------------------------------------------------------
// Get complete text underneath a header
// ---------------------------------------------------------

function getTextBelowHeader(
    pageItems,
    header
) {

    const items =
        findTextBelowHeader(
            pageItems,
            header
        );


    return items
        .map(
            item =>
                item.text.trim()
        )
        .join("\n");
}


// ---------------------------------------------------------
// Get bounding rectangle
// ---------------------------------------------------------

function getTextBounds(
    items
) {

    if (
        !items.length
    ) {

        return null;
    }


    const left =
        Math.min(
            ...items.map(
                item =>
                    item.x
            )
        );


    const right =
        Math.max(
            ...items.map(
                item =>
                    item.x +
                    item.width
            )
        );


    const top =
        Math.max(
            ...items.map(
                item =>
                    item.y +
                    item.height
            )
        );


    const bottom =
        Math.min(
            ...items.map(
                item =>
                    item.y
            )
        );


    return {

        x:
            left,

        y:
            bottom,

        width:
            right - left,

        height:
            top - bottom
    };
}


// ---------------------------------------------------------
// Replace text inside bordered cell
// ---------------------------------------------------------

async function replaceTextBelowHeader(
    pdfDoc,
    page,
    pageItems,
    header,
    newText,
    missingTextMessage
) {

    if (!newText) {

        return false;
    }


    const items =
        findTextBelowHeader(
            pageItems,
            header
        );


    if (
        !items.length
    ) {

        alert(
            missingTextMessage
        );

        return false;
    }


    const bounds =
        getTextBounds(
            items
        );


    if (!bounds) {

        return false;
    }


    const font =
        await pdfDoc.embedFont(
            StandardFonts.Helvetica
        );


    const fontSize =
        items[0].height ||
        9;


    /*
     * ------------------------------------------------------
     * Determine the actual cell bounds.
     *
     * If borders exist, use the borders.
     * Otherwise use the text bounds.
     * ------------------------------------------------------
     */

    let rectangleX =
        bounds.x;


    let rectangleY =
        bounds.y - 7;


    let rectangleWidth =
        bounds.width;


    let rectangleHeight =
        bounds.height + 7;


    if (
        header.xStart !== undefined &&
        header.xEnd !== undefined
    ) {

        rectangleX =
            header.xStart;


        rectangleWidth =
            header.xEnd -
            header.xStart;
    }


    if (
        header.bodyBottomY !== null &&
        header.bodyBottomY !== undefined
    ) {

        rectangleY =
            header.bodyBottomY;

        rectangleHeight =
            (
                header.bodyTopY -
                header.bodyBottomY
            );
    }


    /*
     * Cover existing cell text.
     */

    page.drawRectangle({

        x:
            rectangleX,

        y:
            rectangleY,

        width:
            rectangleWidth,

        height:
            rectangleHeight,

        color:
            rgb(1, 0, 0)
    });


    /*
     * Start replacement at the first
     * existing text position.
     */

    const x =
        items[0].x;


    let y =
        items[0].y;


    /*
     * Use the actual cell width.
     */

    const columnWidth =
        header.cellWidth ||
        header.width ||
        (
            header.xEnd -
            header.xStart
        ) ||
        148;


    /*
     * Newline characters are respected.
     */

    const paragraphs =
        newText
            .split(/\r?\n/);


    const lines = [];


    for (
        const paragraph
        of paragraphs
    ) {

        const wrapped =
            wrapText(
                paragraph,
                font,
                fontSize,
                columnWidth
            );


        if (
            wrapped.length
        ) {

            lines.push(
                ...wrapped
            );

        } else {

            lines.push(
                ""
            );
        }
    }


    const lineHeight =
        fontSize + 2;


    for (
        let i = 0;
        i < lines.length;
        i++
    ) {

        const line =
            lines[i];


        if (!line) {
            continue;
        }


        /*
         * Do not draw below the actual
         * bordered cell.
         */

        if (
            header.bodyBottomY !== null &&
            header.bodyBottomY !== undefined
        ) {

            const lineY =
                y -
                i * lineHeight;


            if (
                lineY <
                header.bodyBottomY
            ) {

                break;
            }
        }


        page.drawText(
            line,
            {

                x,

                y:
                    y -
                    i * lineHeight,

                size:
                    fontSize,

                font,

                color:
                    rgb(0, 0, 0)
            }
        );
    }


    return true;
}


// ---------------------------------------------------------
// Wrap text
// ---------------------------------------------------------

function wrapText(
    text,
    font,
    fontSize,
    maxWidth
) {

    if (
        !text ||
        !text.trim()
    ) {

        return [];
    }


    const words =
        text
            .trim()
            .split(/\s+/);


    const lines = [];


    let currentLine =
        "";


    for (
        const word
        of words
    ) {

        const testLine =
            currentLine
                ? `${currentLine} ${word}`
                : word;


        const width =
            font.widthOfTextAtSize(
                testLine,
                fontSize
            );


        if (
            width <=
            maxWidth
        ) {

            currentLine =
                testLine;

        } else {

            if (
                currentLine
            ) {

                lines.push(
                    currentLine
                );
            }


            currentLine =
                word;
        }
    }


    if (
        currentLine
    ) {

        lines.push(
            currentLine
        );
    }


    return lines;
}


// =========================================================
// CONDITION
// =========================================================

export function findConditionText(
    pageItems,
    conditionHeader
) {

    return findTextBelowHeader(
        pageItems,
        conditionHeader
    );
}


export function getConditionText(
    pageItems,
    conditionHeader
) {

    return getTextBelowHeader(
        pageItems,
        conditionHeader
    );
}


export function replaceConditionText(
    pdfDoc,
    page,
    pageItems,
    conditionHeader,
    newCondition
) {

    return replaceTextBelowHeader(
        pdfDoc,
        page,
        pageItems,
        conditionHeader,
        newCondition,
        "The Condition text underneath the header could not be detected."
    );
}


// =========================================================
// SYMPTOM
// =========================================================

export function findSymptomText(
    pageItems,
    symptomHeader
) {

    return findTextBelowHeader(
        pageItems,
        symptomHeader
    );
}


export function getSymptomText(
    pageItems,
    symptomHeader
) {

    return getTextBelowHeader(
        pageItems,
        symptomHeader
    );
}


export function replaceSymptomText(
    pdfDoc,
    page,
    pageItems,
    symptomHeader,
    newSymptom
) {

    return replaceTextBelowHeader(
        pdfDoc,
        page,
        pageItems,
        symptomHeader,
        newSymptom,
        "The Symptom text underneath the header could not be detected."
    );
}


// =========================================================
// PLANNED INTERVENTION
// =========================================================

export function findInterventionText(
    pageItems,
    interventionHeader
) {

    return findTextBelowHeader(
        pageItems,
        interventionHeader
    );
}


export function getInterventionText(
    pageItems,
    interventionHeader
) {

    return getTextBelowHeader(
        pageItems,
        interventionHeader
    );
}


export function replaceInterventionText(
    pdfDoc,
    page,
    pageItems,
    interventionHeader,
    newIntervention
) {

    return replaceTextBelowHeader(
        pdfDoc,
        page,
        pageItems,
        interventionHeader,
        newIntervention,
        "The Planned Intervention text underneath the header could not be detected."
    );
}


// =========================================================
// PERSON RESPONSIBLE
// =========================================================

export function findResponsibleText(
    pageItems,
    responsibleHeader
) {

    return findTextBelowHeader(
        pageItems,
        responsibleHeader
    );
}


export function getResponsibleText(
    pageItems,
    responsibleHeader
) {

    return getTextBelowHeader(
        pageItems,
        responsibleHeader
    );
}


export function replaceResponsibleText(
    pdfDoc,
    page,
    pageItems,
    responsibleHeader,
    newResponsible
) {

    return replaceTextBelowHeader(
        pdfDoc,
        page,
        pageItems,
        responsibleHeader,
        newResponsible,
        "The Person Responsible text underneath the header could not be detected."
    );
}


// =========================================================
// DESIRED OUTCOME
// =========================================================

export function findOutcomeText(
    pageItems,
    outcomeHeader
) {

    return findTextBelowHeader(
        pageItems,
        outcomeHeader
    );
}


export function getOutcomeText(
    pageItems,
    outcomeHeader
) {

    return getTextBelowHeader(
        pageItems,
        outcomeHeader
    );
}


export function replaceOutcomeText(
    pdfDoc,
    page,
    pageItems,
    outcomeHeader,
    newOutcome
) {

    return replaceTextBelowHeader(
        pdfDoc,
        page,
        pageItems,
        outcomeHeader,
        newOutcome,
        "The Desired Outcome text underneath the header could not be detected."
    );
}


// =========================================================
// TIME FRAME
// =========================================================

export function findTimeframeText(
    pageItems,
    timeframeHeader
) {

    return findTextBelowHeader(
        pageItems,
        timeframeHeader
    );
}


export function getTimeframeText(
    pageItems,
    timeframeHeader
) {

    return getTextBelowHeader(
        pageItems,
        timeframeHeader
    );
}


export function replaceTimeframeText(
    pdfDoc,
    page,
    pageItems,
    timeframeHeader,
    newTimeframe
) {

    return replaceTextBelowHeader(
        pdfDoc,
        page,
        pageItems,
        timeframeHeader,
        newTimeframe,
        "The Time Frame text underneath the header could not be detected."
    );
}


// =========================================================
// PROGNOSIS
// =========================================================

export function findPrognosisText(
    pageItems,
    prognosisHeader
) {

    return findTextBelowHeader(
        pageItems,
        prognosisHeader
    );
}


export function getPrognosisText(
    pageItems,
    prognosisHeader
) {

    return getTextBelowHeader(
        pageItems,
        prognosisHeader
    );
}


export function replacePrognosisText(
    pdfDoc,
    page,
    pageItems,
    prognosisHeader,
    newPrognosis
) {

    return replaceTextBelowHeader(
        pdfDoc,
        page,
        pageItems,
        prognosisHeader,
        newPrognosis,
        "The Prognosis text underneath the header could not be detected."
    );
}