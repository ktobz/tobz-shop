import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Lock, Wallet } from 'lucide-react';
import { CheckoutApi } from '../lib/api';
import { useToast } from '../context/ToastContext';

export default function PaymentMock() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [paying, setPaying] = useState(false);
  const reference = params.get('reference') ?? '';

  const confirm = async () => {
    setPaying(true);
    try {
      const payment = await CheckoutApi.mockConfirm(reference);
      navigate('/checkout/success', { state: { payment, reference: payment.providerRef } });
    } catch (error) {
      toast({ title: 'Payment failed', description: error.message, status: 'error' });
    } finally {
      setPaying(false);
    }
  };

  return (
    <div className="payment-mock">
      <div
        style={{
          width: 56,
          height: 56,
          borderRadius: 16,
          background: 'var(--teal-050)',
          color: 'var(--teal-700)',
          display: 'grid',
          placeItems: 'center',
          margin: '0 auto 16px',
        }}
      >
        <Wallet size={26} />
      </div>
      <span className="eyebrow">Simulated provider</span>
      <h1 style={{ fontSize: 26, margin: '8px 0 8px' }}>Complete your payment</h1>
      <p className="muted small">
        This page stands in for the Paystack authorisation screen in local development. No real
        money moves.
      </p>
      <div className="pill" style={{ margin: '18px auto', display: 'inline-flex' }}>
        Reference <b>{reference || '—'}</b>
      </div>
      <button className="btn btn-primary btn-block btn-lg" onClick={confirm} disabled={paying || !reference}>
        <Lock size={16} /> {paying ? 'Processing…' : 'Authorise payment'}
      </button>
      <p className="tiny muted" style={{ marginTop: 12 }}>
        In production this redirects to Paystack's hosted checkout with signature-verified webhooks.
      </p>
    </div>
  );
}
