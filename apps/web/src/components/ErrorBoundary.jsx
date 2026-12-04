import { Component } from 'react';
import { Link } from 'react-router-dom';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // eslint-disable-next-line no-console
    console.error('tobzshop UI error', error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="container" style={{ padding: '90px 24px' }}>
          <div className="empty-state" style={{ maxWidth: 620, margin: '0 auto' }}>
            <h3>Something went wrong</h3>
            <p>
              We hit an unexpected error. Your bag and account are safe — try reloading, or head
              back to the store.
            </p>
            <div className="row gap-12" style={{ justifyContent: 'center' }}>
              <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
                Reload page
              </button>
              <Link to="/" className="btn btn-secondary">Back home</Link>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
