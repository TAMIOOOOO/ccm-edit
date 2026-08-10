const HEADER_Y_TOLERANCE = 20;
const ROW_ALIGNMENT_TOLERANCE = 6;
const WRAP_GAP_MULTIPLIER = 1.6;
const MAX_TABLE_GAP = 150;
const MIN_HEADER_COLUMNS = 5;

const COLUMN_ORDER = [
    "condition",
    "symptom",
    "intervention",
    "responsible",
    "outcome",
    "timeframe",
    "prognosis"
];

const HEADER_LABEL_MAP = {
    "condition": "condition",
    "symptom": "symptom",
    "planned": "intervention",
    "intervention": "intervention",
    "planned intervention": "intervention",
    "person": "responsible",
    "responsible": "responsible",
    "person responsible": "responsible",
    "desired": "outcome",
    "outcome": "outcome",
    "desired outcome": "outcome",
    "time": "timeframe",
    "frame": "timeframe",
    "timeframe": "timeframe",
    "time frame": "timeframe",
    "prognosis": "prognosis"
};


let detectedTableLayout = null;
let lastTablePage = null;


export function resetPlannedIntervention() {
    detectedTableLayout = null;
    lastTablePage = null;
}


export function extractPlannedIntervention(
    textItems,
    pageNumber = null
) {

    if (
        !Array.isArray(textItems) ||
        textItems.length === 0
    ) {
        return [];
    }


    const header =
        locateHeader(textItems);


    if (header) {

        detectedTableLayout =
            createTableLayout(header);

        lastTablePage =
            pageNumber;
    }


    if (!detectedTableLayout) {
        return [];
    }


    const startY =
        header
            ? header.bottomY
            : Infinity;


    const bodyItems =
        collectTableItems(
            textItems,
            detectedTableLayout,
            startY,
            Boolean(header)
        );


    if (bodyItems.length === 0) {
        return [];
    }


    const byColumn = {};


    for (
        const column
        of detectedTableLayout.columns
    ) {

        byColumn[column.key] = [];
    }


    for (
        const item
        of bodyItems
    ) {

        const column =
            findColumnForX(
                item.x,
                detectedTableLayout.columns
            );


        if (!column) {
            continue;
        }


        byColumn[column.key].push(
            item
        );
    }


    const lineHeight =
        detectedTableLayout.lineHeight > 0
            ? detectedTableLayout.lineHeight
            : estimateLineHeight(
                bodyItems
            );


    const cellsByColumn = {};


    for (
        const column
        of detectedTableLayout.columns
    ) {

        cellsByColumn[column.key] =
            groupItemsIntoCells(
                byColumn[column.key],
                lineHeight
            );
    }


    const rowAnchors =
        buildRowAnchors(
            cellsByColumn,
            detectedTableLayout.columns
        );


    const rows = [];


    for (
        const anchorY
        of rowAnchors
    ) {

        const row = {

            condition: "",
            symptom: "",
            intervention: "",
            responsible: "",
            outcome: "",
            timeframe: "",
            prognosis: "",

            page: pageNumber,

            y: anchorY
        };


        for (
            const column
            of detectedTableLayout.columns
        ) {

            const cell =
                findCellNearY(
                    cellsByColumn[column.key],
                    anchorY,
                    ROW_ALIGNMENT_TOLERANCE
                );


            if (cell) {

                row[column.key] =
                    cell.text;
            }
        }


        const hasContent =
            COLUMN_ORDER.some(
                key =>
                    row[key] &&
                    row[key].trim() !== ""
            );


        if (hasContent) {
            rows.push(row);
        }
    }


    return rows;
}


function locateHeader(textItems) {

    const matches = [];


    for (
        const item
        of textItems
    ) {

        const text =
            normalizeText(
                item.text
            );


        if (!text) {
            continue;
        }


        const key =
            HEADER_LABEL_MAP[text];


        if (!key) {
            continue;
        }


        const width =
            item.width || 0;


        const height =
            item.height || 0;


        matches.push({

            key,

            text:
                item.text,

            x:
                item.x,

            y:
                item.y,

            width,

            height,

            right:
                item.x + width,

            top:
                item.y + height,

            bottom:
                item.y
        });
    }


    if (matches.length === 0) {
        return null;
    }


    const conditionMatches =
        matches.filter(
            item =>
                item.key === "condition"
        );


    if (
        conditionMatches.length === 0
    ) {
        return null;
    }


    for (
        const condition
        of conditionMatches
    ) {

        const sameBand =
            matches.filter(
                item =>
                    Math.abs(
                        item.y -
                        condition.y
                    ) <=
                    HEADER_Y_TOLERANCE
            );


        const columnsByKey =
            new Map();


        for (
            const item
            of sameBand
        ) {

            if (
                !columnsByKey.has(
                    item.key
                )
            ) {

                columnsByKey.set(
                    item.key,
                    item
                );
            }
        }


        const foundKeys =
            [
                ...columnsByKey.keys()
            ];


        if (
            foundKeys.length <
            MIN_HEADER_COLUMNS
        ) {
            continue;
        }


        const headerItems = [];


        for (
            const key
            of COLUMN_ORDER
        ) {

            const item =
                columnsByKey.get(key);


            if (!item) {
                continue;
            }


            headerItems.push(item);
        }


        headerItems.sort(
            (a, b) =>
                a.x - b.x
        );


        if (
            headerItems.length <
            MIN_HEADER_COLUMNS
        ) {
            continue;
        }


        const topY =
            Math.max(
                ...headerItems.map(
                    item =>
                        item.top
                )
            );


        const bottomY =
            Math.min(
                ...headerItems.map(
                    item =>
                        item.bottom
                )
            );


        const lineHeight =
            Math.max(
                ...headerItems.map(
                    item =>
                        item.height || 0
                ),
                1
            );


        const columns =
            buildHeaderColumns(
                headerItems,
                topY,
                bottomY
            );


        if (
            columns.length <
            MIN_HEADER_COLUMNS
        ) {
            continue;
        }


        const xStart =
            Math.min(
                ...columns.map(
                    column =>
                        column.xStart
                )
            );


        const xEnd =
            Math.max(
                ...columns.map(
                    column =>
                        column.xEnd
                )
            );


        return {

            columns,

            xStart,

            xEnd,

            width:
                xEnd - xStart,

            topY,

            bottomY,

            lineHeight,

            items:
                headerItems
        };
    }


    return null;
}


function buildHeaderColumns(
    headerItems,
    topY,
    bottomY
) {

    const columns = [];


    for (
        let i = 0;
        i < headerItems.length;
        i++
    ) {

        const current =
            headerItems[i];


        const next =
            headerItems[i + 1];


        const xStart =
            current.x;


        let xEnd;


        if (next) {

            xEnd =
                next.x;

        } else {

            xEnd =
                current.right;
        }


        if (
            xEnd <= xStart
        ) {
            continue;
        }


        columns.push({

            key:
                current.key,

            text:
                current.text,

            xStart,

            xEnd,

            width:
                xEnd - xStart,

            topY,

            bottomY,

            headerX:
                current.x,

            headerY:
                current.y,

            headerWidth:
                current.width,

            headerHeight:
                current.height
        });
    }


    return columns;
}


function createTableLayout(header) {

    return {

        xStart:
            header.xStart,

        xEnd:
            header.xEnd,

        width:
            header.width,

        topY:
            header.topY,

        bottomY:
            header.bottomY,

        lineHeight:
            header.lineHeight,

        columns:
            header.columns
    };
}


function collectTableItems(
    textItems,
    layout,
    startY,
    hasHeader
) {

    const items = [];


    for (
        const item
        of textItems
    ) {

        const text =
            (item.text || "")
                .trim();


        if (!text) {
            continue;
        }


        const itemLeft =
            item.x;


        const itemRight =
            item.x +
            (item.width || 0);


        if (
            itemRight <
            layout.xStart - 5
        ) {
            continue;
        }


        if (
            itemLeft >
            layout.xEnd + 5
        ) {
            continue;
        }


        if (hasHeader) {

            if (
                item.y >=
                startY - 0.5
            ) {
                continue;
            }
        }


        items.push(item);
    }


    items.sort(
        (a, b) =>
            b.y - a.y
    );


    return items;
}


function findColumnForX(
    x,
    columns
) {

    for (
        const column
        of columns
    ) {

        if (
            x >= column.xStart &&
            x < column.xEnd
        ) {

            return column;
        }
    }


    if (columns.length) {

        const first =
            columns[0];


        const last =
            columns[
                columns.length - 1
            ];


        if (
            x <
            first.xStart
        ) {
            return null;
        }


        if (
            x >=
            last.xEnd
        ) {

            return last;
        }
    }


    return null;
}


function groupItemsIntoCells(
    items,
    lineHeight
) {

    if (
        !items ||
        items.length === 0
    ) {
        return [];
    }


    const sorted =
        [...items].sort(
            (a, b) =>
                b.y - a.y
        );


    const wrapGap =
        Math.max(
            lineHeight *
            WRAP_GAP_MULTIPLIER,
            10
        );


    const cells = [];


    let current = null;
    let previousY = null;


    for (
        const item
        of sorted
    ) {

        if (!current) {

            current = {

                lines: [
                    item.text.trim()
                ],

                topY:
                    item.y,

                bottomY:
                    item.y
            };


            previousY =
                item.y;


            continue;
        }


        const gap =
            previousY -
            item.y;


        if (
            gap >
            MAX_TABLE_GAP
        ) {

            cells.push(
                finalizeCell(
                    current
                )
            );


            current = null;
            previousY = null;


            continue;
        }


        if (
            gap <=
            wrapGap
        ) {

            current.lines.push(
                item.text.trim()
            );


            current.bottomY =
                item.y;

        } else {

            cells.push(
                finalizeCell(
                    current
                )
            );


            current = {

                lines: [
                    item.text.trim()
                ],

                topY:
                    item.y,

                bottomY:
                    item.y
            };
        }


        previousY =
            item.y;
    }


    if (current) {

        cells.push(
            finalizeCell(
                current
            )
        );
    }


    return cells;
}


function finalizeCell(cell) {

    return {

        text:
            cell.lines
                .join(" ")
                .replace(
                    /\s+/g,
                    " "
                )
                .trim(),

        topY:
            cell.topY,

        bottomY:
            cell.bottomY
    };
}


function buildRowAnchors(
    cellsByColumn,
    columns
) {

    const allYs = [];


    for (
        const column
        of columns
    ) {

        const cells =
            cellsByColumn[
                column.key
            ] || [];


        for (
            const cell
            of cells
        ) {

            allYs.push(
                cell.topY
            );
        }
    }


    allYs.sort(
        (a, b) =>
            b - a
    );


    const anchors = [];


    for (
        const y
        of allYs
    ) {

        const existing =
            anchors.find(
                anchor =>
                    Math.abs(
                        anchor - y
                    ) <=
                    ROW_ALIGNMENT_TOLERANCE
            );


        if (
            existing ===
            undefined
        ) {

            anchors.push(y);
        }
    }


    anchors.sort(
        (a, b) =>
            b - a
    );


    return anchors;
}


function findCellNearY(
    cells,
    anchorY,
    tolerance
) {

    return (
        cells.find(
            cell =>
                Math.abs(
                    cell.topY -
                    anchorY
                ) <=
                tolerance
        ) || null
    );
}


function estimateLineHeight(
    items
) {

    if (
        !items ||
        items.length < 2
    ) {
        return 10;
    }


    const heights =
        items
            .map(
                item =>
                    item.height || 0
            )
            .filter(
                height =>
                    height > 0
            );


    if (
        heights.length === 0
    ) {
        return 10;
    }


    heights.sort(
        (a, b) =>
            a - b
    );


    return heights[
        Math.floor(
            heights.length / 2
        )
    ];
}


function normalizeText(text) {

    return String(
        text || ""
    )
        .replace(
            /\s+/g,
            " "
        )
        .trim()
        .toLowerCase();
}


// ---------------------------------------------------------
// Find a single column's header (shared by Condition/Symptom)
// ---------------------------------------------------------

function findColumnHeader(
    textItems,
    columnKey
) {

    const header =
        locateHeader(
            textItems
        );


    if (!header) {
        return null;
    }


    const column =
        header.columns.find(
            item =>
                item.key ===
                columnKey
        );


    if (!column) {
        return null;
    }


    return {

        text:
            column.text,

        x:
            column.headerX,

        y:
            column.headerY,

        width:
            column.headerWidth,

        height:
            column.headerHeight,

        xStart:
            column.xStart,

        xEnd:
            column.xEnd,

        topY:
            column.topY,

        bottomY:
            column.bottomY,

        header
    };
}


export function findConditionHeader(
    textItems
) {

    return findColumnHeader(
        textItems,
        "condition"
    );
}


export function findSymptomHeader(
    textItems
) {

    return findColumnHeader(
        textItems,
        "symptom"
    );
}


export function findInterventionHeader(
    textItems
) {

    return findColumnHeader(
        textItems,
        "intervention"
    );
}


export function findResponsibleHeader(
    textItems
) {

    return findColumnHeader(
        textItems,
        "responsible"
    );
}


export function findOutcomeHeader(
    textItems
) {

    return findColumnHeader(
        textItems,
        "outcome"
    );
}


export function findTimeframeHeader(
    textItems
) {

    return findColumnHeader(
        textItems,
        "timeframe"
    );
}


export function findPrognosisHeader(
    textItems
) {

    return findColumnHeader(
        textItems,
        "prognosis"
    );
}