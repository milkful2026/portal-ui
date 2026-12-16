import { CatalogProduct, CustomerSummary, OfflinePaymentMethod, OfflineSaleLineInput } from '../../../api/types';
import { istToday } from '../../../utils/offlineSale';

/** The offline sale form's state and values (MA-166), shared by the form,
 * its pickers and the record and edit pages. */

/** A product on a form line: its id, how it's shown, and its catalog
 * prices for the prefill (rupees). */
export interface PickedProduct {
  id: string;
  label: string;
  priceB2b?: number | null;
  price?: number | null;
}

export function productOption(p: CatalogProduct): PickedProduct {
  return { id: p.id, label: `${p.name} ${p.unit}`.trim(), priceB2b: p.priceB2b, price: p.price };
}

export interface StaffOption {
  id: string;
  name: string;
}

export interface LineState {
  key: string;
  product: PickedProduct | null;
  qty: string;
  price: string;
}

export interface SaleFormState {
  customer: CustomerSummary | null;
  soldBy: StaffOption | null;
  saleDate: string;
  method: OfflinePaymentMethod | '';
  reference: string;
  lines: LineState[];
  reason: string;
}

export interface SaleFormValues {
  customerSub: string;
  soldByAdminId: string;
  saleDate: string;
  paymentMethod: OfflinePaymentMethod;
  paymentReference: string | null;
  lines: OfflineSaleLineInput[];
  reason: string;
}

let lineCounter = 0;
export function emptyLine(): LineState {
  lineCounter += 1;
  return { key: `line-${lineCounter}`, product: null, qty: '', price: '' };
}

export function emptySale(): SaleFormState {
  return {
    customer: null,
    soldBy: null,
    saleDate: istToday(),
    method: '',
    reference: '',
    lines: [emptyLine(), emptyLine()],
    reason: '',
  };
}

