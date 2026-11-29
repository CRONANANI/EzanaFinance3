'use client';

/**
 * SonarCardBoundary (Sonar 6.7, Nov 29 2026): one card that fails to render does not take the
 * research answer down with it. The failed card is replaced by a short notice in the same
 * place; every other card keeps rendering.
 */
import { Component } from 'react';

export class SonarCardBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    if (typeof console !== 'undefined')
      console.error(`[sonar] card ${this.props.cardId || ''} failed to render`, error);
  }

  render() {
    if (this.state.failed)
      return (
        <div className="srb-card sdash-failed" role="status">
          <p className="sdash-failed-text">
            {this.props.title ? `${this.props.title}: ` : ''}this card could not be displayed. The
            rest of the answer is unaffected.
          </p>
        </div>
      );
    return this.props.children;
  }
}
