// plannedIntervention.js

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


// ---------------------------------------------------------
// Reset
// ---------------------------------------------------------

export function resetPlannedIntervention() {

    detectedTableLayout = null;

    lastTablePage = null;
}


// ---------------------------------------------------------
// Extract Planned Intervention table
// ---------------------------------------------------------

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
        locateHeader(
            textItems
        );


    if (header) {

        detectedTableLayout =
            createTableLayout(
                header
            );

        lastTablePage =
            pageNumber;
    }


    if (!detectedTableLayout) {
        return [];
    }


    const startY =
    header
        ? header.bottomY
        : detectedTableLayout.bottomY;


    const bodyItems =
        collectTableItems(
            textItems,
            detectedTableLayout,
            startY,
            Boolean(header)
        );


    if (
        bodyItems.length === 0
    ) {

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

            conditionCell: null,
            symptomCell: null,
            interventionCell: null,
            responsibleCell: null,
            outcomeCell: null,
            timeframeCell: null,
            prognosisCell: null,

            page:
                pageNumber,

            y:
                anchorY
        };


        for (
            const column
            of detectedTableLayout.columns
        ) {

            const cell =
                findCellNearY(
                    cellsByColumn[
                        column.key
                    ],
                    anchorY,
                    ROW_ALIGNMENT_TOLERANCE
                );


            if (!cell) {
                continue;
            }


            /*
             * Store the cell text.
             */

            row[column.key] =
                cell.text;


            /*
             * IMPORTANT:
             *
             * The cell width ALWAYS comes
             * from the corresponding header.
             *
             * It is NOT calculated from
             * the text.
             */

            row[column.key + "Cell"] = {

                x:
                    column.xStart,

                y:
                    cell.bottomY,

                width:
                    column.width,

                height:
                    cell.topY -
                    cell.bottomY,

                topY:
                    cell.topY,

                bottomY:
                    cell.bottomY,

                text:
                    cell.text
            };
        }


        const hasContent =
            COLUMN_ORDER.some(
                key =>
                    row[key] &&
                    row[key].trim() !== ""
            );


        if (hasContent) {

            rows.push(
                row
            );
        }
    }


    /*
     * Debug output.
     *
     * This allows you to see the
     * exact width and height of
     * every detected cell.
     */

    console.log(
        "PLANNED INTERVENTION ROWS:",
        rows
    );


    return rows;
}

function locateHeader(textItems) {

    const matches = [];

    for (const item of textItems) {

        const text =
            normalizeText(item.text);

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

    if (!matches.length) {
        return null;
    }

    const conditionMatches =
        matches.filter(
            item =>
                item.key === "condition"
        );

    if (!conditionMatches.length) {
        return null;
    }

    for (const condition of conditionMatches) {

        const sameBand =
            matches.filter(
                item =>
                    Math.abs(
                        item.y -
                        condition.y
                    ) <= HEADER_Y_TOLERANCE
            );

        /*
         * ------------------------------------------------------
         * KEEP ALL HEADER LINES
         * ------------------------------------------------------
         *
         * Example:
         *
         * Planned
         * Intervention
         *
         * Both belong to:
         *
         * key = "intervention"
         *
         * Do NOT overwrite the first one.
         */

        const columnsByKey =
            new Map();

        for (const item of sameBand) {

            if (
                !columnsByKey.has(
                    item.key
                )
            ) {

                columnsByKey.set(
                    item.key,
                    []
                );
            }

            columnsByKey
                .get(item.key)
                .push(item);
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

        /*
         * ------------------------------------------------------
         * Build the primary header item for each column.
         * ------------------------------------------------------
         *
         * The first/top line determines the X position.
         * ALL lines are preserved in headerGroups.
         */

        const headerItems = [];

        const headerGroups =
            new Map();

        for (
            const key
            of COLUMN_ORDER
        ) {

            const group =
                columnsByKey.get(
                    key
                );

            if (!group) {
                continue;
            }

            /*
             * PDF coordinates:
             * larger Y = higher on page
             *
             * Therefore descending Y puts
             * the top line first.
             */

            group.sort(
                (a, b) =>
                    b.y - a.y
            );

            headerItems.push(
                group[0]
            );

            headerGroups.set(
                key,
                group
            );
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

        /*
         * ------------------------------------------------------
         * Calculate the COMPLETE header band.
         * ------------------------------------------------------
         */

        const allLines =
            [
                ...headerGroups.values()
            ].flat();

        const topY =
            Math.max(
                ...allLines.map(
                    item =>
                        item.top
                )
            );

        const bottomY =
            Math.min(
                ...allLines.map(
                    item =>
                        item.bottom
                )
            );

        const lineHeight =
            Math.max(
                ...allLines.map(
                    item =>
                        item.height || 0
                ),
                1
            );

        /*
         * ------------------------------------------------------
         * Build columns.
         * ------------------------------------------------------
         */

        const columns =
            buildHeaderColumns(
                headerItems,
                topY,
                bottomY,
                headerGroups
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
                xEnd -
                xStart,

            topY,

            bottomY,

            lineHeight,

            /*
             * Primary header items.
             */
            items:
                headerItems,

            /*
             * Every individual header line.
             */
            headerGroups
        };
    }

    return null;
}


// ---------------------------------------------------------
// Build header columns
// ---------------------------------------------------------

function buildHeaderColumns(
    headerItems,
    topY,
    bottomY,
    headerGroups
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
            xEnd <=
            xStart
        ) {
            continue;
        }

        /*
         * All lines belonging to this
         * particular logical column.
         */

        const lines =
            headerGroups.get(
                current.key
            ) || [
                current
            ];

        /*
         * Highest point of this column.
         */

        const columnHeaderTop =
            Math.max(
                ...lines.map(
                    line =>
                        line.top
                )
            );

        /*
         * Lowest point of this column.
         *
         * For:
         *
         * Planned
         * Intervention
         *
         * this becomes the Y position
         * of "Intervention".
         */

        const columnHeaderBottom =
            Math.min(
                ...lines.map(
                    line =>
                        line.bottom
                )
            );

        columns.push({

            key:
                current.key,

            /*
             * Primary/top header text.
             */

            text:
                current.text,

            xStart,

            xEnd,

            width:
                xEnd -
                xStart,

            /*
             * Table-wide header bounds.
             */

            topY,

            bottomY,

            /*
             * Primary header position.
             */

            headerX:
                current.x,

            headerY:
                current.y,

            headerWidth:
                current.width,

            headerHeight:
                current.height,

            /*
             * ALL lines belonging to
             * this logical header.
             */

            headerLines:
                lines,

            /*
             * This column's actual
             * header bounds.
             */

            columnHeaderTop,

            columnHeaderBottom
        });
    }

    return columns;
}


// ---------------------------------------------------------
// Create table layout
// ---------------------------------------------------------

function createTableLayout(
    header
) {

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


// ---------------------------------------------------------
// Collect table items
// ---------------------------------------------------------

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


        // -------------------------------------------------
        // Stay inside the overall table width
        // -------------------------------------------------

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


        // -------------------------------------------------
        // EXCLUDE TABLE HEADER TEXT
        // -------------------------------------------------
        //
        // Check whether this item is one of the actual
        // detected header items.
        //
        // This prevents:
        //
        // Intervention
        // Responsible
        // Condition
        // Symptom
        // etc.
        //
        // from becoming a table row.
        // -------------------------------------------------

        const isHeaderItem =
    layout.columns.some(
        column => {

            const lines =
                column.headerLines ||
                [
                    {
                        x:
                            column.headerX,

                        y:
                            column.headerY,

                        text:
                            column.text
                    }
                ];

            return lines.some(
                line => {

                    const sameX =
                        Math.abs(
                            item.x -
                            line.x
                        ) <= 2;

                    const sameY =
                        Math.abs(
                            item.y -
                            line.y
                        ) <= HEADER_Y_TOLERANCE;

                    const sameText =
                        normalizeText(
                            item.text
                        ) ===
                        normalizeText(
                            line.text
                        );

                    return (
                        sameX &&
                        sameY &&
                        sameText
                    );
                }
            );
        }
    );

if (isHeaderItem) {
    continue;
}


        // -------------------------------------------------
        // EXCLUDE anything in the header band
        // -------------------------------------------------
        //
        // This is an additional safety check.
        //
        // It is especially useful when a PDF has a repeated
        // table header or when the same table header appears
        // again on another page.
        // -------------------------------------------------

        const headerBandTolerance =
            Math.max(
                HEADER_Y_TOLERANCE,
                layout.lineHeight * 2
            );


        const isInsideHeaderBand =
            item.y <=
                layout.topY + 2 &&
            item.y >=
                layout.bottomY -
                headerBandTolerance;


        if (isInsideHeaderBand) {

            const overlapsTable =
                itemRight >
                    layout.xStart - 5 &&
                itemLeft <
                    layout.xEnd + 5;


            if (overlapsTable) {
                continue;
            }
        }


        // -------------------------------------------------
        // When the header was found on this page,
        // only collect text BELOW the header.
        // -------------------------------------------------

        if (hasHeader) {

            if (
                item.y >=
                startY - 0.5
            ) {

                continue;
            }
        }


        // -------------------------------------------------
        // Add actual body text
        // -------------------------------------------------

        items.push(
            item
        );
    }


    // -----------------------------------------------------
    // Sort from top to bottom
    // -----------------------------------------------------

    items.sort(
        (a, b) =>
            b.y - a.y
    );


    return items;
}


// ---------------------------------------------------------
// Find column for X
// ---------------------------------------------------------

function findColumnForX(
    x,
    columns
) {

    for (
        const column
        of columns
    ) {

        if (
            x >=
                column.xStart &&
            x <
                column.xEnd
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


// ---------------------------------------------------------
// Group items into cells
// ---------------------------------------------------------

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


// ---------------------------------------------------------
// Finalize cell
// ---------------------------------------------------------

function finalizeCell(
    cell
) {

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
            cell.bottomY,

        /*
         * Height belongs to this particular
         * row/cell and therefore can change.
         *
         * Width is NOT calculated here.
         *
         * Width comes from the header column.
         */

        height:
            cell.topY -
            cell.bottomY
    };
}


// ---------------------------------------------------------
// Build row anchors
// ---------------------------------------------------------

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
                        anchor -
                        y
                    ) <=
                    ROW_ALIGNMENT_TOLERANCE
            );


        if (
            existing ===
            undefined
        ) {

            anchors.push(
                y
            );
        }
    }


    anchors.sort(
        (a, b) =>
            b - a
    );


    return anchors;
}


// ---------------------------------------------------------
// Find cell near row Y
// ---------------------------------------------------------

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


// ---------------------------------------------------------
// Estimate line height
// ---------------------------------------------------------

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


// ---------------------------------------------------------
// Normalize text
// ---------------------------------------------------------

function normalizeText(
    text
) {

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
// Find a single column header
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

    /*
     * ------------------------------------------------------
     * Find the LOWEST header line.
     * ------------------------------------------------------
     *
     * Example:
     *
     * Planned       <- higher Y
     * Intervention  <- lower Y
     *
     * We want "Intervention".
     */

    const lines =
        column.headerLines || [];

    let bottomLine = null;

    if (lines.length) {

        bottomLine =
            lines.reduce(
                (lowest, line) =>
                    line.bottom <
                    lowest.bottom
                        ? line
                        : lowest,
                lines[0]
            );
    }

    /*
     * Fallback for single-line headers.
     */

    if (!bottomLine) {

        bottomLine = {

            x:
                column.headerX,

            y:
                column.headerY,

            width:
                column.headerWidth,

            height:
                column.headerHeight,

            top:
                column.headerY +
                column.headerHeight,

            bottom:
                column.headerY
        };
    }

    return {

        text:
            column.text,

        /*
         * X remains anchored to the
         * primary header.
         */

        x:
            column.headerX,

        /*
         * IMPORTANT:
         *
         * Y is now the LOWEST header line.
         */

        y:
            bottomLine.y,

        width:
            column.headerWidth,

        height:
            column.headerHeight,

        /*
         * Actual column boundaries.
         */

        xStart:
            column.xStart,

        xEnd:
            column.xEnd,

        cellWidth:
            column.width,

        /*
         * Table-wide bounds.
         */

        topY:
            column.topY,

        /*
         * IMPORTANT:
         *
         * Use THIS column's own
         * bottom, not the table-wide
         * bottom.
         */

        bottomY:
            column.columnHeaderBottom,

        /*
         * Preserve all header lines.
         */

        headerLines:
            column.headerLines,

        columnHeaderTop:
            column.columnHeaderTop,

        columnHeaderBottom:
            column.columnHeaderBottom,

        header
    };
}

// ---------------------------------------------------------
// Condition header
// ---------------------------------------------------------

export function findConditionHeader(
    textItems
) {

    return findColumnHeader(
        textItems,
        "condition"
    );
}


// ---------------------------------------------------------
// Symptom header
// ---------------------------------------------------------

export function findSymptomHeader(
    textItems
) {

    return findColumnHeader(
        textItems,
        "symptom"
    );
}


// ---------------------------------------------------------
// Planned Intervention header
// ---------------------------------------------------------

export function findInterventionHeader(
    textItems
) {

    return findColumnHeader(
        textItems,
        "intervention"
    );
}


// ---------------------------------------------------------
// Person Responsible header
// ---------------------------------------------------------

export function findResponsibleHeader(
    textItems
) {

    return findColumnHeader(
        textItems,
        "responsible"
    );
}


// ---------------------------------------------------------
// Desired Outcome header
// ---------------------------------------------------------

export function findOutcomeHeader(
    textItems
) {

    return findColumnHeader(
        textItems,
        "outcome"
    );
}


// ---------------------------------------------------------
// Time Frame header
// ---------------------------------------------------------

export function findTimeframeHeader(
    textItems
) {

    return findColumnHeader(
        textItems,
        "timeframe"
    );
}


// ---------------------------------------------------------
// Prognosis header
// ---------------------------------------------------------

export function findPrognosisHeader(
    textItems
) {

    return findColumnHeader(
        textItems,
        "prognosis"
    );
}