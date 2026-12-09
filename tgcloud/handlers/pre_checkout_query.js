import { api, db } from 'sdk';
import { and, eq } from 'sdk/db';
import { paymentTransactions } from '../schema.js';

export default async function (query) {
  const payment = await db.select().from(paymentTransactions)
    .where(eq(paymentTransactions.invoicePayload, String(query.invoice_payload || ''))).get();

  const valid = Boolean(
    payment &&
    payment.status === 'pending' &&
    payment.expiresAt > Math.floor(Date.now() / 1000) &&
    Number(payment.tgId) === Number(query.from?.id) &&
    query.currency === 'XTR' &&
    Number(query.total_amount) === Number(payment.amountStars)
  );

  await api.answerPreCheckoutQuery({
    pre_checkout_query_id: query.id,
    ok: valid,
    ...(!valid ? { error_message: 'This invoice is no longer valid. Please create a new invoice from RxORA.' } : {})
  });
}
