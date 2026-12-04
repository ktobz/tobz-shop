import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, LifeBuoy, MessageSquare, RotateCcw, Star, X } from 'lucide-react';
import { AdminApi } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { dateTime, money, statusLabel } from '../../lib/format';

const TABS = [
  ['tickets', 'Tickets', MessageSquare],
  ['refunds', 'Refunds', RotateCcw],
  ['reviews', 'Reviews', Star],
];

export default function AdminSupport() {
  const { toast } = useToast();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? 'tickets';
  const [tickets, setTickets] = useState([]);
  const [refunds, setRefunds] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    const request =
      tab === 'tickets'
        ? AdminApi.support({ limit: 50 }).then((data) => setTickets(data?.items ?? []))
        : tab === 'refunds'
          ? AdminApi.refunds('pending').then((data) => setRefunds(data ?? []))
          : AdminApi.reviews({ status: 'pending', limit: 50 }).then((data) => setReviews(data?.items ?? []));
    request
      .catch((error) => toast({ title: 'Could not load', description: error.message, status: 'error' }))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const updateTicket = async (ticket, patch) => {
    try {
      const updated = await AdminApi.updateTicket(ticket.id, patch);
      setTickets((current) => current.map((item) => (item.id === ticket.id ? { ...item, ...updated } : item)));
      toast({ title: 'Ticket updated', status: 'success' });
    } catch (error) {
      toast({ title: 'Update failed', description: error.message, status: 'error' });
    }
  };

  const approve = async (refund) => {
    try {
      await AdminApi.approveRefund(refund.id);
      setRefunds((current) => current.filter((item) => item.id !== refund.id));
      toast({ title: 'Refund approved and processed', status: 'success' });
    } catch (error) {
      toast({ title: 'Approval failed', description: error.message, status: 'error' });
    }
  };

  const reject = async (refund) => {
    const note = window.prompt('Reason for rejection (optional)', '') ?? '';
    try {
      await AdminApi.rejectRefund(refund.id, note);
      setRefunds((current) => current.filter((item) => item.id !== refund.id));
      toast({ title: 'Refund rejected', status: 'info' });
    } catch (error) {
      toast({ title: 'Rejection failed', description: error.message, status: 'error' });
    }
  };

  const moderate = async (review, status) => {
    try {
      await AdminApi.moderateReview(review.id, status);
      setReviews((current) => current.filter((item) => item.id !== review.id));
      toast({ title: `Review ${status}`, status: 'success' });
    } catch (error) {
      toast({ title: 'Moderation failed', description: error.message, status: 'error' });
    }
  };

  return (
    <div>
      <div className="admin-page-head">
        <div>
          <h1>Support & moderation</h1>
          <p>Tickets, refund approvals and review moderation in one queue.</p>
        </div>
        <span className="pill"><LifeBuoy size={14} /> SLA · 1 business day</span>
      </div>

      <div className="admin-toolbar">
        {TABS.map(([key, label, Icon]) => (
          <button
            key={key}
            className={`btn btn-sm ${tab === key ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setParams({ tab: key }, { replace: true })}
          >
            <Icon size={14} /> {label}
          </button>
        ))}
        <div className="spacer" />
        <button className="btn btn-ghost btn-sm" onClick={load}>Refresh</button>
      </div>

      {loading ? <div className="skeleton" style={{ height: 280, borderRadius: 16 }} /> : null}

      {!loading && tab === 'tickets' ? (
        <div className="stack gap-12">
          {tickets.length ? tickets.map((ticket) => (
            <div className="chart-card" key={ticket.id}>
              <div className="row between wrap gap-12">
                <div>
                  <div className="row gap-8">
                    <b style={{ fontFamily: 'var(--font-head)', fontSize: 14 }}>{ticket.subject}</b>
                    <span className={`badge ${ticket.priority === 'high' ? 'badge-low' : 'badge'}`}>{ticket.priority}</span>
                    {ticket.orderNumber ? <span className="badge badge-new">{ticket.orderNumber}</span> : null}
                  </div>
                  <div className="tiny muted">{ticket.email} · {ticket.topic} · {dateTime(ticket.createdAt)}</div>
                </div>
                <div className="row gap-8">
                  <select className="status-select" value={ticket.status} onChange={(event) => updateTicket(ticket, { status: event.target.value })}>
                    {['open', 'pending', 'resolved', 'closed'].map((status) => <option key={status} value={status}>{status}</option>)}
                  </select>
                  <select className="status-select" value={ticket.priority} onChange={(event) => updateTicket(ticket, { priority: event.target.value })}>
                    {['low', 'normal', 'high', 'urgent'].map((priority) => <option key={priority} value={priority}>{priority}</option>)}
                  </select>
                </div>
              </div>
              <p className="small" style={{ margin: '10px 0 0', color: 'var(--slate)' }}>{ticket.message}</p>
            </div>
          )) : <div className="empty-state"><h3>No tickets</h3><p>The support queue is clear.</p></div>}
        </div>
      ) : null}

      {!loading && tab === 'refunds' ? (
        <div className="stack gap-12">
          {refunds.length ? refunds.map((refund) => (
            <div className="chart-card" key={refund.id}>
              <div className="row between wrap gap-12">
                <div>
                  <b style={{ fontFamily: 'var(--font-head)', fontSize: 14 }}>{money(refund.amountCents)} refund</b>
                  <div className="tiny muted">{refund.reason} · Order {refund.order?.orderNumber ?? refund.orderId.slice(0, 8)}</div>
                </div>
                <div className="row gap-8">
                  <button className="btn btn-primary btn-sm" onClick={() => approve(refund)}><Check size={13} /> Approve</button>
                  <button className="btn btn-ghost btn-sm" onClick={() => reject(refund)}><X size={13} /> Reject</button>
                </div>
              </div>
            </div>
          )) : <div className="empty-state"><h3>No pending refunds</h3><p>High-value refunds that need approval will appear here.</p></div>}
        </div>
      ) : null}

      {!loading && tab === 'reviews' ? (
        <div className="stack gap-12">
          {reviews.length ? reviews.map((review) => (
            <div className="chart-card" key={review.id}>
              <div className="row between wrap gap-12">
                <div>
                  <div className="row gap-8">
                    <b style={{ fontFamily: 'var(--font-head)', fontSize: 14 }}>{review.title ?? 'Review'}</b>
                    <span className="badge badge-new">{review.rating}★</span>
                    {review.isVerified ? <span className="badge badge-stock">Verified</span> : null}
                  </div>
                  <div className="tiny muted">{review.author} · {review.product?.title ?? 'Product'} · {dateTime(review.createdAt)}</div>
                  <p className="small" style={{ margin: '8px 0 0' }}>{review.body}</p>
                </div>
                <div className="row gap-8">
                  <button className="btn btn-primary btn-sm" onClick={() => moderate(review, 'approved')}><Check size={13} /> Approve</button>
                  <button className="btn btn-ghost btn-sm" onClick={() => moderate(review, 'rejected')}><X size={13} /> Reject</button>
                </div>
              </div>
            </div>
          )) : <div className="empty-state"><h3>No pending reviews</h3><p>New reviews waiting for moderation will appear here.</p></div>}
        </div>
      ) : null}
    </div>
  );
}
