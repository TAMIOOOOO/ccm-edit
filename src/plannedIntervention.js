// plannedIntervention.js
//
// Parses and redraws the "Planned Intervention" table found in CCM Monthly
// Review PDFs.
//
// The parser works purely from PDF.js text-item coordinates (x, y, width,
// height) - it never relies on line breaks or regular expressions to find
// field boundaries, because individual cells (Condition, Intervention,
// Desired Outcome, etc.) frequently wrap onto multiple physical lines and
// the underlying PDF content stream does NOT always emit those lines (or
// even whole columns) in top-to-bottom reading order. Instead:
//
//   1. The header row ("Condition" ... "Prognosis") is located to establish
//      the x-position (left edge) of every column.
//   2. Every remaining text item below the header is bucketed into a column
//      purely by its x coordinate.
//   3. Within each column, consecutive items are merged into "cells" by
//      comparing the vertical gap between them against the document's own
//      measured line height (small gap = wrapped line of the same cell,
//      larger gap = a new row, very large gap = the table has ended).
//   4. Cells from every column are then re-aligned into unified rows by
//      clustering their top-of-cell Y coordinates, since a row's first
//      line starts at (approximately) the same Y across every column even
//      though the columns were not necessarily drawn in that order.
//
// The renderer (renderPlannedIntervention) is a completely independent,
// self-contained table drawer: it erases whatever previously occupied the
// table's bounding box and redraws the header + every row from scratch,
// wrapping text, growing row heights to fit, vertically centering each
// cell, and drawing full borders/gridlines. It supports any number of rows.

import { rgb } from "pdf-lib";

// =====================================================================
// LAYOUT CONFIGURATION
// =====================================================================
// All coordinates are in unscaled PDF points (bottom-left origin, y-up),
// the same coordinate space used by both pdf-lib and the raw x/y values
// pdf.js exposes on each text item (item.transform[4] / item.transform[5]).
//
// `y` is the position of the TOP of the table (the top edge of the header
// row). Rows are drawn downward (decreasing y) from there.
export const TABLE = {
    x: 40,
    y: 620,
    width: 520,
    headerHeight: 22,
    fontSize: 8,
    padding: 4,
    lineHeight: 10, // vertical space consumed per line of wrapped text
    columns: [
        { key: "condition", label: "Condition", width: 80 },
        { key: "symptom", label: "Symptom", width: 65 },
        { key: "intervention", label: "Planned Intervention", width: 160 },
        { key: "responsible", label: "Person Responsible", width: 55 },
        { key: "outcome", label: "Desired Outcome", width: 95 },
        { key: "timeframe", label: "Time Frame", width: 40 },
        { key: "prognosis", label: "Prognosis", width: 45 }
    ]
};

// Maximum vertical gap (in PDF points) between two consecutive items in the
// same column before we conclude the table has ended (as opposed to simply
// starting a new, possibly tall, row). This has to be larger than the
// biggest realistic row height, but smaller than the gap you'd expect
// between the table and unrelated content further down the page.
const MAX_ROW_GAP = 150;

// Multiplier applied to the detected single-line height to decide whether
// two vertically-adjacent items in the same column belong to the same
// wrapped cell (small gap) or are the start of a new row (bigger gap).
const WRAP_GAP_MULTIPLIER = 1.6;

// Tolerance (in PDF points) used when clustering row "anchor" Y values
// together across columns - different columns' first lines for the same
// logical row are rarely pixel-perfect aligned in real-world PDFs.
const ROW_ALIGNMENT_TOLERANCE = 6;

// Recognized header labels, mapped to their target column key. Multi-word
// headers ("Planned Intervention", "Person Responsible") are frequently
// split into two separate text items stacked on two lines, so both words
// are mapped to the same column key.
const HEADER_LABEL_MAP = {
    condition: "condition",
    symptom: "symptom",
    planned: "intervention",
    intervention: "intervention",
    "planned intervention": "intervention",
    person: "responsible",
    responsible: "responsible",
    "person responsible": "responsible",
    "desired outcome": "outcome",
    outcome: "outcome",
    "time frame": "timeframe",
    timeframe: "timeframe",
    prognosis: "prognosis"
};

// =====================================================================
// PARSER
// =====================================================================

/**
 * Extract the Planned Intervention table from a single page's worth of
 * PDF.js text items.
 *
 * @param {Array<{text:string,x:number,y:number,width:number,height:number}>} textItems
 *   Text items exactly as produced by the existing extraction code
 *   (item.transform[4] -> x, item.transform[5] -> y).
 * @returns {Array<{condition:string,symptom:string,intervention:string,
 *   responsible:string,outcome:string,timeframe:string,prognosis:string}>}
 */
export function extractPlannedIntervention(textItems) {

    if (!Array.isArray(textItems) || textItems.length === 0) {
        return [];
    }

    // ---- 1. Locate the header row and derive column boundaries ----
    const header = locateHeader(textItems);

    if (!header) {
        // No "Condition" / "Prognosis" header pair found on this page -
        // there is no Planned Intervention table here.
        return [];
    }

    const columnBounds = buildColumnBounds(header.columns, TABLE.x + TABLE.width);

    // ---- 2. Collect every body item strictly below the header ----
    const bodyItems = textItems.filter(item => {
        const text = (item.text || "").trim();
        if (text === "") return false;
        if (item.y >= header.bottomY - 0.5) return false; // still part of header
        const x = item.x;
        return x >= columnBounds[0].xStart - 5 &&
               x <= columnBounds[columnBounds.length - 1].xEnd + 5;
    });

    if (bodyItems.length === 0) {
        return [];
    }

    // ---- 3. Bucket every body item into its column ----
    const byColumn = {};
    for (const col of columnBounds) {
        byColumn[col.key] = [];
    }

    for (const item of bodyItems) {
        const col = findColumnForX(item.x, columnBounds);
        if (col) {
            byColumn[col.key].push(item);
        }
    }

    // Estimate a single line's height from the header itself (the gap
    // between its two stacked lines), falling back to the tallest item's
    // own height if the header only occupies a single line.
    const lineHeight = header.lineHeight > 0 ? header.lineHeight : TABLE.lineHeight;

    // ---- 4. Within each column, merge items into cells (wrap-aware) ----
    const cellsByColumn = {};
    for (const col of columnBounds) {
        cellsByColumn[col.key] = groupItemsIntoCells(byColumn[col.key], lineHeight);
    }

    // ---- 5. Re-align cells across columns into unified rows ----
    const rowAnchors = buildRowAnchors(cellsByColumn, columnBounds);

    const rows = rowAnchors.map(anchorY => {
        const row = {
            condition: "",
            symptom: "",
            intervention: "",
            responsible: "",
            outcome: "",
            timeframe: "",
            prognosis: ""
        };

        for (const col of columnBounds) {
            const cell = findCellNearY(cellsByColumn[col.key], anchorY, ROW_ALIGNMENT_TOLERANCE);
            if (cell) {
                row[col.key] = cell.text;
            }
        }

        return row;
    });

    return rows;
}

/**
 * Find the header row items ("Condition" ... "Prognosis") and derive, for
 * each column, its left-edge (x) position plus the overall header's top/
 * bottom Y and line height.
 */
function locateHeader(textItems) {

    const rawMatches = []; // { key, x, y }

    for (const item of textItems) {
        const text = (item.text || "").trim();
        if (text === "") continue;

        const key = HEADER_LABEL_MAP[text.toLowerCase()];
        if (key) {
            rawMatches.push({ key, x: item.x, y: item.y });
        }
    }

    // "Condition" and "Prognosis" are single-word column headers that can't
    // be confused with anything else (unlike "Planned"/"Intervention" or
    // "Person"/"Responsible", which can also appear as a section title
    // elsewhere on the page, e.g. a "Planned Intervention" heading drawn
    // above the table). Use Condition's Y as the anchor for the header row
    // band, and discard any match that isn't actually on that row.
    const conditionMatch = rawMatches.find(m => m.key === "condition");
    if (!conditionMatch) {
        return null;
    }

    // The header can span at most two stacked lines (e.g. "Planned" /
    // "Intervention"). Anything further from Condition's Y than that is a
    // different piece of text entirely and must be excluded.
    const HEADER_BAND = 20;
    const matches = rawMatches.filter(m =>
        m.y <= conditionMatch.y + 2 && m.y >= conditionMatch.y - HEADER_BAND
    );

    const hasCondition = matches.some(m => m.key === "condition");
    const hasPrognosis = matches.some(m => m.key === "prognosis");

    if (!hasCondition || !hasPrognosis) {
        return null;
    }

    // For every column key, the header's x is the MIN x among its matches
    // (both stacked lines of a two-line header share the same left edge).
    const columnOrder = ["condition", "symptom", "intervention", "responsible", "outcome", "timeframe", "prognosis"];
    const columns = [];

    for (const key of columnOrder) {
        const forKey = matches.filter(m => m.key === key);
        if (forKey.length === 0) continue;
        const x = Math.min(...forKey.map(m => m.x));
        columns.push({ key, x });
    }

    columns.sort((a, b) => a.x - b.x);

    const allY = matches.map(m => m.y);
    const topY = Math.max(...allY);
    const bottomY = Math.min(...allY);
    const lineHeight = topY - bottomY;

    return { columns, topY, bottomY, lineHeight };
}

/**
 * Turn an ordered list of {key, x} header columns into full [xStart, xEnd)
 * ranges, so any body item can be assigned to exactly one column by x.
 */
function buildColumnBounds(columns, tableRightEdge) {
    return columns.map((col, i) => {
        const xStart = col.x;
        const xEnd = i + 1 < columns.length ? columns[i + 1].x : tableRightEdge;
        return { key: col.key, xStart, xEnd };
    });
}

/**
 * Assign an x coordinate to a column. Columns are contiguous
 * ([xStart, xEnd) ranges that exactly touch their neighbors), and because
 * every column's text is left-aligned, real content frequently starts
 * exactly ON a boundary (x === column.xStart). Rather than padding both
 * edges of every range (which creates overlapping "ambiguous zones" right
 * at the boundary and misassigns that text to the previous column), this
 * picks the RIGHTMOST column whose start is still <= x (with a small
 * tolerance for floating point / rounding noise).
 */
function findColumnForX(x, columnBounds) {
    let best = null;
    for (const col of columnBounds) {
        if (x >= col.xStart - 1.5) {
            best = col;
        } else {
            break;
        }
    }
    return best;
}

/**
 * Merge a column's items (already unsorted) into cells. Items are first
 * sorted top-to-bottom, then consecutive items are merged into the same
 * cell as long as the vertical gap between them looks like a wrapped line
 * rather than the start of a new row. A gap larger than MAX_ROW_GAP means
 * the table has ended and any further items are discarded.
 */
function groupItemsIntoCells(items, lineHeight) {

    if (items.length === 0) return [];

    const sorted = [...items].sort((a, b) => b.y - a.y);

    const wrapGap = lineHeight * WRAP_GAP_MULTIPLIER;

    const cells = [];
    let current = null;
    let previousY = null;

    for (const item of sorted) {

        if (current === null) {
            current = { lines: [item.text.trim()], topY: item.y, bottomY: item.y };
            previousY = item.y;
            continue;
        }

        const gap = previousY - item.y;

        if (gap > MAX_ROW_GAP) {
            // Table has ended - stop processing this column entirely.
            break;
        }

        if (gap <= wrapGap) {
            // Same cell, wrapped onto a new line.
            current.lines.push(item.text.trim());
            current.bottomY = item.y;
        } else {
            // New row starts here.
            cells.push(finalizeCell(current));
            current = { lines: [item.text.trim()], topY: item.y, bottomY: item.y };
        }

        previousY = item.y;
    }

    if (current) {
        cells.push(finalizeCell(current));
    }

    return cells;
}

function finalizeCell(cell) {
    return {
        text: cell.lines.join(" ").replace(/\s+/g, " ").trim(),
        topY: cell.topY,
        bottomY: cell.bottomY
    };
}

/**
 * Build the sorted list of unique row "anchor" Y positions by clustering
 * every column's cells' topY values together within a small tolerance.
 */
function buildRowAnchors(cellsByColumn, columnBounds) {

    const allTopYs = [];
    for (const col of columnBounds) {
        for (const cell of cellsByColumn[col.key]) {
            allTopYs.push(cell.topY);
        }
    }

    allTopYs.sort((a, b) => b - a);

    const anchors = [];
    for (const y of allTopYs) {
        const existing = anchors.find(a => Math.abs(a - y) <= ROW_ALIGNMENT_TOLERANCE);
        if (!existing) {
            anchors.push(y);
        }
    }

    // anchors were pushed in descending-y order already, but the tolerance
    // matching above can occasionally let one slip in slightly out of
    // order - re-sort defensively.
    anchors.sort((a, b) => b - a);

    return anchors;
}

function findCellNearY(cells, anchorY, tolerance) {
    return cells.find(cell => Math.abs(cell.topY - anchorY) <= tolerance) || null;
}

// =====================================================================
// RENDERER
// =====================================================================

/**
 * Erase whatever currently occupies the table's bounding box on the page
 * (the original header + rows), by painting a white rectangle over it.
 *
 * Because we cannot know the exact height of the OLD table without
 * re-parsing it, this clears a generously tall region below TABLE.y. If a
 * larger old table needs to be cleared, pass a taller `height`.
 */
function eraseOldTable(page, height = 400) {
    const margin = 24; // generous horizontal/vertical buffer around TABLE's configured box
    page.drawRectangle({
        x: TABLE.x - margin,
        y: TABLE.y - height,
        width: TABLE.width + margin * 2,
        height: height + TABLE.headerHeight + margin,
        color: rgb(1, 1, 1)
    });
}

/**
 * Compute each column's absolute x start/width, given the table's left
 * edge and the configured column widths.
 */
function measureColumnWidths(columns, startX) {
    let x = startX;
    return columns.map(col => {
        const measured = { key: col.key, label: col.label, x, width: col.width };
        x += col.width;
        return measured;
    });
}

/**
 * Greedy word-wrap: splits `text` into an array of lines, each of which
 * fits within `maxWidth` (in PDF points) when rendered with `font` at
 * `fontSize`.
 */
function wrapText(text, maxWidth, font, fontSize) {

    if (!text) return [""];

    const words = text.split(/\s+/).filter(Boolean);
    if (words.length === 0) return [""];

    const lines = [];
    let currentLine = "";

    for (const word of words) {

        const candidate = currentLine === "" ? word : `${currentLine} ${word}`;
        const candidateWidth = font.widthOfTextAtSize(candidate, fontSize);

        if (candidateWidth <= maxWidth || currentLine === "") {
            // Either it fits, or it's a single very long word that has to
            // go on its own line regardless (further split below).
            if (candidateWidth <= maxWidth) {
                currentLine = candidate;
                continue;
            }
        }

        if (currentLine !== "") {
            lines.push(currentLine);
            currentLine = "";
        }

        // Handle a single word wider than the whole column by
        // hard-breaking it character by character.
        if (font.widthOfTextAtSize(word, fontSize) > maxWidth) {
            let chunk = "";
            for (const char of word) {
                const test = chunk + char;
                if (font.widthOfTextAtSize(test, fontSize) > maxWidth && chunk !== "") {
                    lines.push(chunk);
                    chunk = char;
                } else {
                    chunk = test;
                }
            }
            currentLine = chunk;
        } else {
            currentLine = word;
        }
    }

    if (currentLine !== "") {
        lines.push(currentLine);
    }

    return lines.length > 0 ? lines : [""];
}

/**
 * Compute the total height (in PDF points) required to render a single
 * row, by wrapping every column's text and taking the tallest resulting
 * cell.
 */
function calculateRowHeight(row, columns, font, fontSize, padding, lineHeight) {

    let maxLines = 1;

    for (const col of columns) {
        const value = row[col.key] || "";
        const usableWidth = col.width - padding * 2;
        const lines = wrapText(value, usableWidth, font, fontSize);
        maxLines = Math.max(maxLines, lines.length);
    }

    return maxLines * lineHeight + padding * 2;
}

/**
 * Draw a single cell's (possibly multi-line, vertically centered,
 * left-aligned) text content.
 */
function drawCell(page, text, x, y, width, height, font, fontSize, padding, lineHeight) {

    const usableWidth = width - padding * 2;
    const lines = wrapText(text || "", usableWidth, font, fontSize);

    const textBlockHeight = lines.length * lineHeight;

    // Vertically center the block of lines within the cell.
    let cursorY = y - (height - textBlockHeight) / 2 - lineHeight * 0.8;

    for (const line of lines) {
        page.drawText(line, {
            x: x + padding,
            y: cursorY,
            size: fontSize,
            font,
            color: rgb(0, 0, 0)
        });
        cursorY -= lineHeight;
    }
}

/**
 * Draw a full row (every column's cell) at the given top-left (x, y),
 * returning the row's computed height so the caller can advance to the
 * next row.
 */
function drawRow(page, row, x, y, columns, font, fontSize, padding, lineHeight) {

    const rowHeight = calculateRowHeight(row, columns, font, fontSize, padding, lineHeight);

    let cursorX = x;
    for (const col of columns) {
        const value = row[col.key] || "";
        drawCell(page, value, cursorX, y, col.width, rowHeight, font, fontSize, padding, lineHeight);
        cursorX += col.width;
    }

    return rowHeight;
}

/**
 * Draw the outer table border, the vertical column separators, and the
 * horizontal separators between every row (including the header).
 *
 * @param {Array<number>} rowBoundaries Y positions of every horizontal
 *   line to draw, from the top of the header down to the bottom of the
 *   last row (inclusive of both ends).
 */
function drawBorders(page, x, topY, width, columns, rowBoundaries) {

    const bottomY = rowBoundaries[rowBoundaries.length - 1];
    const totalHeight = topY - bottomY;
    const lineColor = rgb(0, 0, 0);
    const lineThickness = 0.75;

    // Outer rectangle.
    page.drawRectangle({
        x,
        y: bottomY,
        width,
        height: totalHeight,
        borderColor: lineColor,
        borderWidth: lineThickness
    });

    // Horizontal separators (one per row boundary, including header top
    // and the very bottom of the table).
    for (const y of rowBoundaries) {
        page.drawLine({
            start: { x, y },
            end: { x: x + width, y },
            thickness: lineThickness,
            color: lineColor
        });
    }

    // Vertical separators between columns.
    let cursorX = x;
    for (const col of columns) {
        page.drawLine({
            start: { x: cursorX, y: topY },
            end: { x: cursorX, y: bottomY },
            thickness: lineThickness,
            color: lineColor
        });
        cursorX += col.width;
    }
    // Rightmost edge.
    page.drawLine({
        start: { x: cursorX, y: topY },
        end: { x: cursorX, y: bottomY },
        thickness: lineThickness,
        color: lineColor
    });
}

/**
 * Erase and completely redraw the Planned Intervention table.
 *
 * @param {import("pdf-lib").PDFPage} page  The pdf-lib page to draw on.
 * @param {Array<object>} data  Row objects as returned by
 *   extractPlannedIntervention (possibly edited by the user).
 * @param {import("pdf-lib").PDFFont} font  An embedded pdf-lib font.
 * @returns {{ endY: number }}  The Y coordinate immediately below the
 *   last row that was drawn, so callers can position further content.
 */
export function renderPlannedIntervention(page, data, font) {

    const rows = Array.isArray(data) ? data : [];
    const columns = measureColumnWidths(TABLE.columns, TABLE.x);
    const { fontSize, padding, lineHeight, headerHeight } = TABLE;

    // Erase a region tall enough to cover the old table. We size it off
    // the greater of (a) a safe default and (b) an estimate based on the
    // new row count, so re-rendering with more rows than before doesn't
    // leave old content peeking out below.
    const estimatedHeight = headerHeight + rows.length * (lineHeight * 4 + padding * 2) + 40;
    eraseOldTable(page, Math.max(400, estimatedHeight));

    const rowBoundaries = [TABLE.y];

    // ---- Header ----
    // Header labels ("Person Responsible", "Desired Outcome", etc.) can be
    // wider than their column, so they're wrapped and vertically centered
    // using the exact same drawCell() logic as body rows, and the header's
    // height grows to fit however many lines that wrapping produces
    // (never shrinking below the configured TABLE.headerHeight).
    let headerLines = 1;
    for (const col of columns) {
        const usableWidth = col.width - padding * 2;
        const lines = wrapText(col.label, usableWidth, font, fontSize);
        headerLines = Math.max(headerLines, lines.length);
    }
    const resolvedHeaderHeight = Math.max(headerHeight, headerLines * lineHeight + padding * 2);

    let cursorX = TABLE.x;
    for (const col of columns) {
        drawCell(page, col.label, cursorX, TABLE.y, col.width, resolvedHeaderHeight, font, fontSize, padding, lineHeight);
        cursorX += col.width;
    }

    let y = TABLE.y - resolvedHeaderHeight;
    rowBoundaries.push(y);

    // ---- Rows ----
    for (const row of rows) {
        const rowHeight = drawRow(page, row, TABLE.x, y, columns, font, fontSize, padding, lineHeight);
        y -= rowHeight;
        rowBoundaries.push(y);
    }

    // ---- Borders (outer box + gridlines) ----
    drawBorders(page, TABLE.x, TABLE.y, TABLE.width, columns, rowBoundaries);

    return { endY: y };
}