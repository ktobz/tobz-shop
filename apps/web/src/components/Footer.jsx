import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Instagram, Twitter, Youtube } from 'lucide-react';
import BrandMark from './BrandMark';
import { useToast } from '../context/ToastContext';

export default function Footer() {
  const { toast } = useToast();
  const [email, setEmail] = useState('');

  const subscribe = (event) => {
    event.preventDefault();
    if (!email.trim()) return;
    toast({
      title: 'You’re on the list',
      description: 'Look out for a welcome note with your 10% code.',
      status: 'success',
    });
    setEmail('');
  };

  return (
    <footer className="footer">
      <div className="container">
        <div className="footer-grid">
          <div>
            <BrandMark light />
            <p style={{ marginTop: 16 }}>
              Considered products, honest prices and checkout that simply works. Designed for the
              everyday extraordinary.
            </p>
            <div className="row gap-12" style={{ marginTop: 18 }}>
              <a href="#instagram" aria-label="Instagram" className="pill" style={{ background: 'rgba(255,255,255,0.06)', borderColor: 'rgba(255,255,255,0.12)', color: '#c6d2df' }}>
                <Instagram size={14} />
              </a>
              <a href="#twitter" aria-label="Twitter" className="pill" style={{ background: 'rgba(255,255,255,0.06)', borderColor: 'rgba(255,255,255,0.12)', color: '#c6d2df' }}>
                <Twitter size={14} />
              </a>
              <a href="#youtube" aria-label="YouTube" className="pill" style={{ background: 'rgba(255,255,255,0.06)', borderColor: 'rgba(255,255,255,0.12)', color: '#c6d2df' }}>
                <Youtube size={14} />
              </a>
            </div>
          </div>

          <div>
            <h4>Shop</h4>
            <Link to="/catalog?sort=newest" className="footer-link">New arrivals</Link>
            <Link to="/catalog?sort=popular" className="footer-link">Best sellers</Link>
            <Link to="/catalog?onSale=true" className="footer-link">Flash deals</Link>
            <Link to="/catalog?category=audio" className="footer-link">Audio</Link>
            <Link to="/catalog?category=workspace" className="footer-link">Workspace</Link>
            <Link to="/wishlist" className="footer-link">Wishlist</Link>
          </div>

          <div>
            <h4>Support</h4>
            <Link to="/track" className="footer-link">Track your order</Link>
            <Link to="/returns" className="footer-link">Returns portal</Link>
            <Link to="/contact" className="footer-link">Contact us</Link>
            <Link to="/account" className="footer-link">My account</Link>
            <Link to="/terms" className="footer-link">Terms & privacy</Link>
            <Link to="/warranty" className="footer-link">Warranty</Link>
          </div>

          <div>
            <h4>The tobzshop edit</h4>
            <p style={{ marginTop: 0 }}>
              Early access to drops, member-only pricing and the occasional good read.
            </p>
            <form className="footer-news" onSubmit={subscribe}>
              <input
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                aria-label="Email address"
              />
              <button className="btn btn-primary" type="submit" aria-label="Subscribe">
                <ArrowRight size={16} />
              </button>
            </form>
            <p className="tiny" style={{ marginTop: 10, color: '#7d90a4' }}>
              By subscribing you agree to our privacy policy. Unsubscribe anytime.
            </p>
          </div>
        </div>

        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} tobzshop. All rights reserved.</span>
          <span>Built with care · Lagos → worldwide</span>
          <div className="footer-pay">
            <span>VISA</span>
            <span>MASTERCARD</span>
            <span>STRIPE</span>
            <span>PAYSTACK</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
