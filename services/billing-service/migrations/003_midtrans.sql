-- Pemetaan internal untuk callback tanpa JWT. Data pembayaran tetap dilindungi RLS.
CREATE TABLE midtrans_orders(order_id varchar(64) PRIMARY KEY, tenant_id uuid NOT NULL);
CREATE UNIQUE INDEX one_pending_payment ON payment_transactions(tenant_id,invoice_id) WHERE status='pending';
