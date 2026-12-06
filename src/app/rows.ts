import { useApp } from './ctx';
import { toExpense, toggleTx } from './actions';
import type { RowActions } from '../components/common';
import { openTx } from '../modals/TxForm';
import { askDelete } from '../modals/forms';

/** Tick / edit / delete handlers shared by every list of entries. */
export function useRowActions(): RowActions {
  const { store, eng } = useApp();
  return { toggle: (id) => toggleTx(store, eng, id), edit: (id) => openTx({ id }), remove: (id) => askDelete(id), toExp: (id) => toExpense(store, id) };
}
