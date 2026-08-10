// interventionRow.js

import {
    StandardFonts,
    rgb
} from "pdf-lib";


// ---------------------------------------------------------
// Find the text underneath a header (shared by every column)
// ---------------------------------------------------------

function findTextBelowHeader(
    pageItems,
    header
) {

    if (!header) {
        return [];
    }

    const headerX =
        header.x || 0;

    const headerY =
        header.y || 0;

    const columnWidth =
        header.cellWidth ||
        header.width ||
        148;

    const headerBottom =
        headerY - 5;


    const candidates =
        pageItems.filter(item => {

            const itemX =
                item.x || 0;

            const itemY =
                item.y || 0;

            const itemRight =
                itemX + (item.width || 0);

            const columnRight =
                headerX + columnWidth;


            const isBelowHeader =
                itemY < headerBottom;

            const overlapsColumn =
                itemRight > headerX &&
                itemX < columnRight;

            const hasText =
                item.text &&
                item.text.trim();


            return (
                isBelowHeader &&
                overlapsColumn &&
                hasText
            );
        });


    /*
     * Sort from the text closest to the header
     * downwards.
     *
     * PDF coordinates increase upward, so the
     * larger Y value is physically higher.
     */

    candidates.sort(
        (a, b) =>
            b.y - a.y
    );


    if (!candidates.length) {
        return [];
    }


    /*
     * We only want the first text block underneath
     * the header.
     *
     * Once a large vertical gap is encountered,
     * assume the column's block has ended.
     */

    const result = [];

    let previousY =
        candidates[0].y;


    for (const item of candidates) {

        const verticalGap =
            previousY - item.y;


        /*
         * Normal wrapped lines should be relatively
         * close together.
         *
         * A large gap means we probably reached
         * another row.
         */

        if (
            result.length > 0 &&
            verticalGap > 25
        ) {
            break;
        }


        result.push(item);

        previousY =
            item.y;
    }


    return result;
}


// ---------------------------------------------------------
// Get the complete text underneath a header (shared)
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
        .map(item =>
            item.text.trim()
        )
        .join(" ");
}


// ---------------------------------------------------------
// Get the bounding rectangle of a set of text items (shared)
// ---------------------------------------------------------

function getTextBounds(
    items
) {

    if (!items.length) {
        return null;
    }


    const left =
        Math.min(
            ...items.map(
                item => item.x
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
                item => item.y
            )
        );


    return {
        x: left,
        y: bottom,
        width: right - left,
        height: top - bottom
    };
}


// ---------------------------------------------------------
// Replace the text underneath a header (shared by every column)
//
// This is the single implementation for the "cover the old
// text, then draw the new text" behavior. Every column's
// replace function below calls this — none of them draw
// their own rectangle/text.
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


    if (!items.length) {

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


    /*
     * Determine the font size from the
     * existing text.
     */

    const fontSize =
        items[0].height ||
        9;


    /*
     * Cover the existing text.
     */

    page.drawRectangle({

        x:
            bounds.x,

        y:
            bounds.y - 7,

        width:
            bounds.width,

        height:
            bounds.height + 7,

        color:
            rgb(1, 0, 0)
    });


    /*
     * Draw the replacement text.
     *
     * Start at the same position as the original
     * text.
     */

    const x =
        items[0].x;


    const y =
        items[0].y;


    /*
     * The new text can be longer than the old text.
     *
     * Wrap it to the column width.
     */

    const columnWidth =
        header.cellWidth ||
        header.width ||
        (
            header.xEnd -
            header.xStart
        ) ||
        148;


    const lines =
        wrapText(
            newText,
            font,
            fontSize,
            columnWidth
        );


    /*
     * Draw each line.
     */

    const lineHeight =
        fontSize + 2;


    for (
        let i = 0;
        i < lines.length;
        i++
    ) {

        page.drawText(
            lines[i],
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
// Wrap text according to the column width
// ---------------------------------------------------------

function wrapText(
    text,
    font,
    fontSize,
    maxWidth
) {

    const words =
        text
            .trim()
            .split(/\s+/);


    const lines = [];

    let currentLine = "";


    for (const word of words) {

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
            width <= maxWidth
        ) {

            currentLine =
                testLine;

        } else {

            if (currentLine) {
                lines.push(
                    currentLine
                );
            }

            currentLine =
                word;
        }
    }


    if (currentLine) {
        lines.push(
            currentLine
        );
    }


    return lines;
}


// ---------------------------------------------------------
// Condition header
// ---------------------------------------------------------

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


// ---------------------------------------------------------
// Symptom header
// ---------------------------------------------------------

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


// ---------------------------------------------------------
// Planned Intervention header
// ---------------------------------------------------------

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


// ---------------------------------------------------------
// Person Responsible header
// ---------------------------------------------------------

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


// ---------------------------------------------------------
// Desired Outcome header
// ---------------------------------------------------------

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


// ---------------------------------------------------------
// Time Frame header
// ---------------------------------------------------------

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


// ---------------------------------------------------------
// Prognosis header
// ---------------------------------------------------------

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