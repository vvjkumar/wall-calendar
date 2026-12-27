import { verticalCompactor, type Compactor } from 'react-grid-layout/core';

/**
 * Widgets float up to fill gaps, except the one being resized: it stays under the finger and pushes the others down.
 * Without this, pulling a widget into a tall neighbour throws the widget being held below that neighbour.
 */
export const holdCompactor = (held: { current: string | null }): Compactor => ({
  ...verticalCompactor,
  compact: (layout, cols) => !held.current ? verticalCompactor.compact(layout, cols)
    : verticalCompactor.compact(layout.map(l => (l.i === held.current ? { ...l, static: true } : l)), cols).map(l => (l.i === held.current ? { ...l, static: false } : l)),
});
