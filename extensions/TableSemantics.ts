import Table from '@tiptap/extension-table';
import type { EditorState, Transaction } from '@tiptap/pm/state';
import {
    CellSelection,
    isInTable,
    mergeCells,
    selectedRect,
    splitCell,
    tableNodeTypes,
} from '@tiptap/pm/tables';

type TableRect = ReturnType<typeof selectedRect>;
type Dispatch = ((tr: Transaction) => void) | undefined;

/**
 * Positions (relatives au tableau) des cellules des lignes couvertes par la
 * sélection. On prend toute la largeur de la ligne : « En-tête » doit agir sur
 * la ligne entière, même si une seule cellule est sélectionnée.
 */
function selectedRowCells(state: EditorState): { rect: TableRect; cells: number[] } | null {
    if (!isInTable(state)) return null;

    const rect = selectedRect(state);
    const cells = new Set<number>();

    for (let row = rect.top; row < rect.bottom; row += 1) {
        const rowCells = rect.map.cellsInRect({
            left: 0,
            top: row,
            right: rect.map.width,
            bottom: row + 1,
        });
        rowCells.forEach((cell) => cells.add(cell));
    }

    return { rect, cells: [...cells] };
}

/** Vrai si toutes les cellules des lignes sélectionnées sont des en-têtes. */
export function isSelectedRowHeader(state: EditorState): boolean {
    const selection = selectedRowCells(state);
    if (!selection || selection.cells.length === 0) return false;

    const types = tableNodeTypes(state.schema);
    return selection.cells.every(
        (cell) => selection.rect.table.nodeAt(cell)?.type === types.header_cell
    );
}

function toggleSelectedRowsHeader(state: EditorState, dispatch: Dispatch): boolean {
    const selection = selectedRowCells(state);
    if (!selection) return false;

    const types = tableNodeTypes(state.schema);
    const allHeader = isSelectedRowHeader(state);
    const target = allHeader ? types.cell : types.header_cell;
    const tr = state.tr;

    for (const relativePos of selection.cells) {
        const pos = selection.rect.tableStart + relativePos;
        const cell = tr.doc.nodeAt(pos);
        if (cell && cell.type !== target) {
            tr.setNodeMarkup(pos, target, cell.attrs);
        }
    }

    if (dispatch && tr.docChanged) dispatch(tr);
    return true;
}

/**
 * Fusionne les cellules sélectionnées. Le type de la cellule fusionnée reste
 * un en-tête uniquement si toutes les cellules fusionnées en étaient.
 * Cela évite qu'une fusion th + td propage un en-tête après scission.
 */
function mergeSelectedCells(state: EditorState, dispatch: Dispatch): boolean {
    if (!(state.selection instanceof CellSelection)) return false;

    const selection = selectedRowCells(state);
    if (!selection) return false;

    const types = tableNodeTypes(state.schema);
    const cells = new Set<number>();
    const rect = selection.rect;

    for (let row = rect.top; row < rect.bottom; row += 1) {
        rect.map
            .cellsInRect({ left: rect.left, top: row, right: rect.right, bottom: row + 1 })
            .forEach((cell) => cells.add(cell));
    }

    const allHeader =
        cells.size > 0 &&
        [...cells].every((cell) => rect.table.nodeAt(cell)?.type === types.header_cell);
    const target = allHeader ? types.header_cell : types.cell;

    return mergeCells(state, (tr) => {
        const mergedSelection = tr.selection;
        if (mergedSelection instanceof CellSelection) {
            const mergedPos = mergedSelection.$anchorCell.pos;
            const mergedCell = tr.doc.nodeAt(mergedPos);
            if (mergedCell && mergedCell.type !== target) {
                tr.setNodeMarkup(mergedPos, target, mergedCell.attrs);
            }
        }
        dispatch?.(tr);
    });
}

/**
 * Table Tiptap avec des en-têtes de ligne qui suivent réellement la sélection.
 * Les commandes natives de `prosemirror-tables` ciblent la première ligne du
 * tableau, ce qui rend le bouton « En-tête » incohérent dans une cellule.
 */
export const SemanticTable = Table.extend({
    addCommands() {
        return {
            ...this.parent?.(),
            toggleHeaderRow:
                () =>
                    ({ state, dispatch }: { state: EditorState; dispatch: Dispatch }) =>
                        toggleSelectedRowsHeader(state, dispatch),
            mergeCells:
                () =>
                    ({ state, dispatch }: { state: EditorState; dispatch: Dispatch }) =>
                        mergeSelectedCells(state, dispatch),
            splitCell:
                () =>
                    ({ state, dispatch }: { state: EditorState; dispatch: Dispatch }) =>
                        splitCell(state, dispatch),
        } as any;
    },
});

export default SemanticTable;
