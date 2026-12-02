import { CheckCircle2, Clock, Eye, EyeOff, FileText, Lock } from 'lucide-react';
import { useState } from 'react';
import type { Transaction } from '../types';
import { formatCurrencyINR } from '../utils/commerce';
import { decryptPayload } from '../utils/crypto';

interface BillingTransactionsProps {
  transactions: Transaction[];
  encryptionKey: string;
}

interface DecryptedReceipt {
  recipient: string;
  phoneMask: string;
  instrumentMask: string;
  gatewayRef: string;
}

export function BillingTransactions({ transactions, encryptionKey }: BillingTransactionsProps) {
  const [decryptedMap, setDecryptedMap] = useState<Record<string, DecryptedReceipt>>({});
  const [decryptError, setDecryptError] = useState('');

  const settledTotal = transactions
    .filter((t) => t.status === 'Settled')
    .reduce((acc, t) => acc + t.amount, 0);
  const pendingCodTotal = transactions
    .filter((t) => t.status === 'Pending COD')
    .reduce((acc, t) => acc + t.amount, 0);

  const handleToggleDecrypt = async (txn: Transaction) => {
    if (decryptedMap[txn.id]) {
      setDecryptedMap((prev) => {
        const next = { ...prev };
        delete next[txn.id];
        return next;
      });
      return;
    }

    if (!txn.encryptedReceiptMeta) {
      setDecryptedMap((prev) => ({
        ...prev,
        [txn.id]: {
          recipient: 'Verified Account Holder',
          phoneMask: 'Verified Account',
          instrumentMask: `${txn.method} Gateway`,
          gatewayRef: txn.referenceId,
        },
      }));
      return;
    }

    try {
      setDecryptError('');
      const decoded = await decryptPayload<DecryptedReceipt>(
        txn.encryptedReceiptMeta,
        encryptionKey,
      );
      setDecryptedMap((prev) => ({ ...prev, [txn.id]: decoded }));
    } catch {
      setDecryptError('Unable to decrypt receipt with the active session key.');
    }
  };

  return (
    <section aria-labelledby="billing-heading" className="space-y-8">
      <div className="flex flex-col gap-2 border-b border-slate-200 pb-6 dark:border-slate-800">
        <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
          My Transactions &amp; Billing
        </p>
        <h1
          id="billing-heading"
          className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white"
        >
          Payment Ledger &amp; Encrypted Receipts
        </h1>
      </div>

      {/* Summary Strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Settled Payments (UPI / Card)</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-white">
            {formatCurrencyINR(settledTotal)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Cash on Delivery Pending</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-white">
            {formatCurrencyINR(pendingCodTotal)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Vault Protection</p>
          <p className="mt-2 flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
            <Lock className="h-4 w-4" aria-hidden="true" />
            AES-GCM 256-Bit Encrypted
          </p>
        </div>
      </div>

      {decryptError && (
        <p className="text-xs font-medium text-red-600 dark:text-red-400">{decryptError}</p>
      )}

      {/* High-Density Transaction Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                <th className="px-5 py-3.5">Reference ID</th>
                <th className="px-5 py-3.5">Order</th>
                <th className="px-5 py-3.5">Gateway</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Amount</th>
                <th className="px-5 py-3.5 text-right">Encrypted Vault</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {transactions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-500">
                    No billing transactions recorded yet.
                  </td>
                </tr>
              ) : (
                transactions.map((txn) => {
                  const revealed = decryptedMap[txn.id];
                  return (
                    <tr
                      key={txn.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-5 py-4 font-mono text-xs font-medium text-slate-900 dark:text-white">
                        <div className="flex items-center gap-2">
                          <FileText className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                          <span>{txn.referenceId}</span>
                        </div>
                        {revealed && (
                          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                            {revealed.recipient} · {revealed.instrumentMask} · {revealed.phoneMask}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-4 font-mono text-xs text-slate-700 dark:text-slate-300">
                        {txn.orderNumber}
                      </td>
                      <td className="px-5 py-4 text-xs font-medium text-slate-700 dark:text-slate-300">
                        {txn.method}
                      </td>
                      <td className="px-5 py-4 text-xs font-medium">
                        {txn.status === 'Settled' ? (
                          <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Settled
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                            Pending COD
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-4 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums dark:text-white">
                        {formatCurrencyINR(txn.amount)}
                      </td>
                      <td className="px-5 py-4 text-right">
                        <button
                          type="button"
                          onClick={() => void handleToggleDecrypt(txn)}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
                        >
                          {revealed ? (
                            <>
                              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                              Hide PII
                            </>
                          ) : (
                            <>
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              Decrypt
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
