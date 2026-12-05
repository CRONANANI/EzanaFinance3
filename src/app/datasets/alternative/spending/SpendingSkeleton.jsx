/**
 * Consumer Spending loading state (Dec 5 2026): skeleton bars in the final layout (the
 * control row, the KPI strip and the four section rows), so nothing jumps when the
 * data arrives. No spinner. Server component.
 */
import '../consumer-spending.css';
import '@/styles/home-canvas.css';

const Bar = ({ w = '100%', h = 12 }) => (
  <span className="csp-skel" style={{ width: w, height: h }} />
);

function Block({ title = '40%', h = 220 }) {
  return (
    <div className="csp-sec">
      <div className="csp-head">
        <Bar w={title} h={18} />
      </div>
      <span className="csp-skel" style={{ width: '100%', height: h }} />
    </div>
  );
}

export default function SpendingSkeleton() {
  return (
    <div
      className="csp-page ez-canvas"
      aria-busy="true"
      aria-label="Loading consumer spending data"
    >
      <div className="csp-controls">
        <Bar w="38%" h={28} />
      </div>
      <div className="csp-kpis">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="csp-kpi">
            <Bar w="50%" h={10} />
            <Bar w="70%" h={26} />
            <Bar w="60%" h={10} />
          </div>
        ))}
      </div>
      <div className="csp-row csp-row--a">
        <Block h={300} />
        <Block title="50%" h={260} />
      </div>
      <div className="csp-row csp-row--b">
        <Block h={260} />
        <Block h={260} />
      </div>
      <div className="csp-row csp-row--c">
        <Block h={360} />
        <Block h={360} />
      </div>
    </div>
  );
}
