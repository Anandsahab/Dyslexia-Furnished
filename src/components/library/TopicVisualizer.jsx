// src/components/library/TopicVisualizer.jsx
// Interactive algorithm and ML visualizers migrated from js/library.js.
// Uses real React state and topic workspace data without static placeholder buttons.

import React, { useState, useEffect } from 'react';
import styles from './TopicWorkspace.module.css';

function BinarySearchViz() {
  const arr = [2, 5, 8, 12, 16, 23, 38, 56, 72, 91];
  const target = 23;
  const [range, setRange] = useState({ low: 0, high: arr.length - 1 });

  const mid = Math.floor((range.low + range.high) / 2);
  const isFinished = range.low > range.high || arr[mid] === target;

  const handleStep = () => {
    if (isFinished) {
      setRange({ low: 0, high: arr.length - 1 });
      return;
    }
    if (target > arr[mid]) {
      setRange({ low: mid + 1, high: range.high });
    } else {
      setRange({ low: range.low, high: mid - 1 });
    }
  };

  return (
    <div className={styles.vizBody}>
      <div className={styles.vizLabel}>Searching for {target} in sorted array</div>
      <div className={styles.vizLegend}>
        <span className={styles.vizLegendItem}>
          <span className={styles.vizDot} style={{ background: 'var(--copper)' }} /> Low / High
        </span>
        <span className={styles.vizLegendItem}>
          <span className={styles.vizDot} style={{ background: 'var(--text-primary)' }} /> Midpoint ({arr[mid]})
        </span>
        <span className={styles.vizLegendItem}>
          <span className={styles.vizDot} style={{ background: 'var(--sage)' }} /> Target Found
        </span>
      </div>
      <div className={styles.vizArrayRow}>
        {arr.map((val, i) => {
          const outOfRange = i < range.low || i > range.high;
          const isMid = i === mid && range.low <= range.high;
          const isFound = isMid && val === target;
          return (
            <div
              key={val}
              className={`${styles.vizElem} ${isMid ? styles.vizElemActive : ''} ${isFound ? styles.vizElemFound : ''}`}
              style={{
                opacity: outOfRange ? 0.35 : 1,
                borderColor: i === range.low ? 'var(--copper)' : i === range.high ? 'var(--text-muted)' : undefined
              }}
            >
              <span>{val}</span>
            </div>
          );
        })}
      </div>
      <p className={styles.vizNote}>
        {arr[mid] === target
          ? `Found target ${target} at index ${mid}.`
          : `Interval [${range.low}, ${range.high}] · mid = ${mid} (value ${arr[mid]})`}
      </p>
      <div className={styles.vizControls}>
        <button type="button" className="btn btn-outline btn-sm" onClick={handleStep}>
          {isFinished ? 'Restart' : 'Next Step'}
        </button>
      </div>
    </div>
  );
}

function ArraysViz() {
  const arr = [42, 17, 8, 99, 56, 23, 71, 34];
  const [highlightIdx, setHighlightIdx] = useState(0);

  return (
    <div className={styles.vizBody}>
      <div className={styles.vizLabel}>Contiguous Memory Array (O(1) Access)</div>
      <div className={styles.vizArrayRow}>
        {arr.map((val, i) => (
          <div
            key={i}
            className={`${styles.vizElem} ${i === highlightIdx ? styles.vizElemActive : ''}`}
          >
            <span className={styles.vizSub}>[{i}]</span>
            <span>{val}</span>
          </div>
        ))}
      </div>
      <p className={styles.vizNote}>arr[{highlightIdx}] = {arr[highlightIdx]}</p>
      <div className={styles.vizControls}>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => setHighlightIdx((prev) => (prev + 1) % arr.length)}
        >
          Scan Index
        </button>
      </div>
    </div>
  );
}

function LinkedListsViz() {
  const values = [10, 23, 42, 56, 78];
  const [reversed, setReversed] = useState(false);
  const display = reversed ? [...values].reverse() : values;

  return (
    <div className={styles.vizBody}>
      <div className={styles.vizLabel}>Singly Linked List Nodes &amp; Pointers</div>
      <div className={styles.vizLinkedList}>
        {display.map((val, i) => (
          <div key={`${val}-${i}`} className={styles.vizNode}>
            <div className={`${styles.vizNodeRect} ${i === 0 ? styles.vizNodeActive : ''}`}>
              <span>{val}</span>
              <span className={styles.vizSub}>next</span>
            </div>
            <span className={styles.vizArrow} aria-hidden="true">→</span>
          </div>
        ))}
        <div className={`${styles.vizNodeRect} ${styles.vizNullNode}`}>null</div>
      </div>
      <div className={styles.vizControls}>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => setReversed((prev) => !prev)}
        >
          Reverse Pointers
        </button>
      </div>
    </div>
  );
}

function StackViz() {
  const [stack, setStack] = useState([3, 7, 1]);
  const [nextVal, setNextVal] = useState(9);

  const handlePush = () => {
    if (stack.length >= 7) return;
    setStack((prev) => [...prev, nextVal]);
    setNextVal((prev) => (prev + 4) % 45 + 2);
  };

  const handlePop = () => {
    if (stack.length === 0) return;
    setStack((prev) => prev.slice(0, -1));
  };

  return (
    <div className={styles.vizBody}>
      <div className={styles.vizLabel}>Stack Data Structure (LIFO)</div>
      <div className={styles.vizStack}>
        {stack.length === 0 ? (
          <p className={styles.vizNote}>Stack is empty</p>
        ) : (
          [...stack].reverse().map((val, revIdx) => {
            const isTop = revIdx === 0;
            return (
              <div
                key={`${val}-${revIdx}`}
                className={`${styles.vizElem} ${styles.vizStackItem} ${isTop ? styles.vizElemActive : ''}`}
              >
                {val} {isTop ? '← Top' : ''}
              </div>
            );
          })
        )}
      </div>
      <div className={styles.vizControls}>
        <button type="button" className="btn btn-outline btn-sm" onClick={handlePush} disabled={stack.length >= 7}>
          Push ({nextVal})
        </button>
        <button type="button" className="btn btn-outline btn-sm" onClick={handlePop} disabled={stack.length === 0}>
          Pop
        </button>
      </div>
    </div>
  );
}

function QueueViz() {
  const [queue, setQueue] = useState([5, 2, 8]);
  const [nextVal, setNextVal] = useState(14);

  const handleEnqueue = () => {
    if (queue.length >= 7) return;
    setQueue((prev) => [...prev, nextVal]);
    setNextVal((prev) => (prev + 5) % 40 + 1);
  };

  const handleDequeue = () => {
    if (queue.length === 0) return;
    setQueue((prev) => prev.slice(1));
  };

  return (
    <div className={styles.vizBody}>
      <div className={styles.vizLabel}>Queue Data Structure (FIFO)</div>
      <div className={styles.vizArrayRow}>
        {queue.length === 0 ? (
          <p className={styles.vizNote}>Queue is empty</p>
        ) : (
          queue.map((val, i) => (
            <div
              key={`${val}-${i}`}
              className={`${styles.vizElem} ${i === 0 ? styles.vizElemActive : ''}`}
            >
              <span>{val}</span>
              <span className={styles.vizSub}>
                {i === 0 ? 'Front' : i === queue.length - 1 ? 'Rear' : ''}
              </span>
            </div>
          ))
        )}
      </div>
      <div className={styles.vizControls}>
        <button type="button" className="btn btn-outline btn-sm" onClick={handleEnqueue} disabled={queue.length >= 7}>
          Enqueue ({nextVal})
        </button>
        <button type="button" className="btn btn-outline btn-sm" onClick={handleDequeue} disabled={queue.length === 0}>
          Dequeue
        </button>
      </div>
    </div>
  );
}

function RecursionViz() {
  const treeSteps = [
    'fib(4)',
    'fib(4) → fib(3) + fib(2)',
    'fib(3) → fib(2) + fib(1) ; fib(2) → fib(1) + fib(0)',
    'Base cases reached: fib(1)=1, fib(0)=0',
    'Unwinding: fib(2)=1, fib(3)=2, fib(4)=3'
  ];
  const [step, setStep] = useState(0);

  return (
    <div className={styles.vizBody}>
      <div className={styles.vizLabel}>Recursion Call Stack &amp; Tree (fib(4))</div>
      <div className={styles.vizTree}>
        {treeSteps.slice(0, step + 1).map((text, i) => (
          <div key={text} className={`${styles.vizTreeNode} ${i === step ? styles.vizNodeActive : ''}`}>
            {text}
          </div>
        ))}
      </div>
      <div className={styles.vizControls}>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => setStep((prev) => (prev + 1) % treeSteps.length)}
        >
          {step < treeSteps.length - 1 ? 'Next Step' : 'Restart'}
        </button>
      </div>
    </div>
  );
}

function SortingViz() {
  const stages = [
    { desc: 'Initial Array', data: [64, 34, 25, 12, 22, 11, 90] },
    { desc: 'Divide: Split into halves', data: [34, 64, 25, 12, 22, 11, 90] },
    { desc: 'Merge & Sort subarrays', data: [25, 34, 64, 11, 12, 22, 90] },
    { desc: 'Final Merged Sorted Array', data: [11, 12, 22, 25, 34, 64, 90] }
  ];
  const [step, setStep] = useState(0);
  const current = stages[step];

  return (
    <div className={styles.vizBody}>
      <div className={styles.vizLabel}>Merge Sort Stages</div>
      <p className={styles.vizNote}>{current.desc} ({step + 1}/{stages.length})</p>
      <div className={styles.vizArrayRow}>
        {current.data.map((val, idx) => (
          <div
            key={`${val}-${idx}`}
            className={`${styles.vizElem} ${step === stages.length - 1 ? styles.vizElemFound : ''}`}
          >
            {val}
          </div>
        ))}
      </div>
      <div className={styles.vizControls}>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => setStep((prev) => (prev + 1) % stages.length)}
        >
          {step < stages.length - 1 ? 'Next Stage' : 'Restart'}
        </button>
      </div>
    </div>
  );
}

function TreesViz() {
  // Inorder sequence on BST 4(2(1,3),6): 1 -> 2 -> 3 -> 4 -> 6
  const inorderNodes = [
    { id: 3, label: '1 (Left.Left)' },
    { id: 1, label: '2 (Left)' },
    { id: 4, label: '3 (Left.Right)' },
    { id: 0, label: '4 (Root)' },
    { id: 2, label: '6 (Right)' }
  ];
  const [step, setStep] = useState(0);
  const activeId = inorderNodes[step].id;

  return (
    <div className={styles.vizBody}>
      <div className={styles.vizLabel}>Binary Search Tree Inorder Traversal</div>
      <div className={styles.vizTree}>
        <div className={styles.vizTreeRow}>
          <div className={`${styles.vizTreeNode} ${activeId === 0 ? styles.vizNodeActive : ''}`}>4</div>
        </div>
        <div className={styles.vizTreeRow}>
          <div className={`${styles.vizTreeNode} ${activeId === 1 ? styles.vizNodeActive : ''}`}>2</div>
          <span className={styles.vizTreeBranch}>↙ ↘</span>
          <div className={`${styles.vizTreeNode} ${activeId === 2 ? styles.vizNodeActive : ''}`}>6</div>
        </div>
        <div className={styles.vizTreeRow}>
          <div className={`${styles.vizTreeNode} ${activeId === 3 ? styles.vizNodeActive : ''}`}>1</div>
          <div className={`${styles.vizTreeNode} ${activeId === 4 ? styles.vizNodeActive : ''}`}>3</div>
        </div>
      </div>
      <p className={styles.vizNote}>Visiting: {inorderNodes[step].label}</p>
      <div className={styles.vizControls}>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => setStep((prev) => (prev + 1) % inorderNodes.length)}
        >
          Inorder Step
        </button>
      </div>
    </div>
  );
}

function GraphsViz() {
  const bfsOrder = [0, 1, 2, 3];
  const [visitedIdx, setVisitedIdx] = useState(0);

  return (
    <div className={styles.vizBody}>
      <div className={styles.vizLabel}>Graph BFS Traversal</div>
      <div className={styles.vizArrayRow}>
        {bfsOrder.map((node, i) => (
          <div
            key={node}
            className={`${styles.vizElem} ${styles.vizWideElem} ${i <= visitedIdx ? styles.vizElemFound : ''}`}
          >
            Node {node}
          </div>
        ))}
      </div>
      <p className={styles.vizNote}>
        Visited order: {bfsOrder.slice(0, visitedIdx + 1).map((n) => `Node ${n}`).join(' → ')}
      </p>
      <div className={styles.vizControls}>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => setVisitedIdx((prev) => (prev + 1) % bfsOrder.length)}
        >
          {visitedIdx < bfsOrder.length - 1 ? 'Visit Next Node' : 'Restart'}
        </button>
      </div>
    </div>
  );
}

function DynamicProgrammingViz() {
  const fibs = [0, 1, 1, 2, 3, 5, 8, 13, 21, 34];
  const [count, setCount] = useState(3);

  return (
    <div className={styles.vizBody}>
      <div className={styles.vizLabel}>DP Memoization Table (Fibonacci)</div>
      <div className={styles.vizArrayRow}>
        {fibs.slice(0, count).map((val, i) => (
          <div
            key={i}
            className={`${styles.vizElem} ${i === count - 1 ? styles.vizElemActive : ''}`}
          >
            <span className={styles.vizSub}>dp[{i}]</span>
            <span>{val}</span>
          </div>
        ))}
      </div>
      <div className={styles.vizControls}>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => setCount((prev) => (prev < fibs.length ? prev + 1 : 2))}
        >
          {count < fibs.length ? 'Compute Next Cell' : 'Reset Table'}
        </button>
      </div>
    </div>
  );
}

function LinearRegressionViz() {
  const steps = [
    { slope: 1.80, mse: 0.042 },
    { slope: 1.95, mse: 0.018 },
    { slope: 2.00, mse: 0.009 }
  ];
  const [stepIdx, setStepIdx] = useState(0);
  const current = steps[stepIdx];

  return (
    <div className={styles.vizBody}>
      <div className={styles.vizLabel}>Linear Regression (y = mx + c Line Fit)</div>
      <div className={styles.vizFormula}>
        Model: ŷ = {current.slope.toFixed(2)} · x + 2.50
      </div>
      <p className={styles.vizNote}>
        Mean Squared Error (MSE): <strong style={{ color: 'var(--sage)' }}>{current.mse.toFixed(3)}</strong>
      </p>
      <div className={styles.vizControls}>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => setStepIdx((prev) => (prev + 1) % steps.length)}
        >
          Adjust Gradient Step
        </button>
      </div>
    </div>
  );
}

function LogisticRegressionViz() {
  const [isPositive, setIsPositive] = useState(true);
  const prob = isPositive ? 0.85 : 0.22;

  return (
    <div className={styles.vizBody}>
      <div className={styles.vizLabel}>Logistic Regression (Sigmoid Probability)</div>
      <div className={styles.vizFormula}>
        σ(z) = 1 / (1 + e⁻ᶻ) = {prob.toFixed(2)}
      </div>
      <p className={styles.vizNote} style={{ color: isPositive ? 'var(--sage)' : 'var(--copper)', fontWeight: 600 }}>
        {isPositive ? 'Decision: Class 1 (Positive Prediction)' : 'Decision: Class 0 (Negative Prediction)'}
      </p>
      <div className={styles.vizControls}>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => setIsPositive((prev) => !prev)}
        >
          Toggle Input Vector
        </button>
      </div>
    </div>
  );
}

function ClassificationViz() {
  const [threshold, setThreshold] = useState(0.5);
  const sampleProb = 0.68;
  const predictedPositive = sampleProb >= threshold;

  return (
    <div className={styles.vizBody}>
      <div className={styles.vizLabel}>Decision Boundary Classification</div>
      <div className={styles.vizArrayRow}>
        <div className={`${styles.vizElem} ${styles.vizWideElem} ${predictedPositive ? styles.vizElemFound : ''}`}>
          Class A [P={sampleProb.toFixed(2)}]
        </div>
        <div className={`${styles.vizElem} ${styles.vizWideElem} ${!predictedPositive ? styles.vizElemActive : ''}`}>
          Class B [1−P={(1 - sampleProb).toFixed(2)}]
        </div>
      </div>
      <label className={styles.vizSliderLabel} htmlFor="classification-threshold">
        Decision Threshold: {threshold.toFixed(2)} → Predicted: <strong>{predictedPositive ? 'Class A' : 'Class B'}</strong>
      </label>
      <input
        id="classification-threshold"
        type="range"
        min="0.20"
        max="0.90"
        step="0.05"
        value={threshold}
        onChange={(e) => setThreshold(parseFloat(e.target.value))}
        className={styles.vizRange}
      />
    </div>
  );
}

function KMeansViz() {
  const [iteration, setIteration] = useState(1);

  return (
    <div className={styles.vizBody}>
      <div className={styles.vizLabel}>K-Means Centroid Convergence (k = 3)</div>
      <div className={styles.vizArrayRow}>
        <div className={`${styles.vizElem} ${styles.vizWideElem} ${styles.vizElemActive}`}>Cluster 1 (μ₁)</div>
        <div className={`${styles.vizElem} ${styles.vizWideElem} ${styles.vizElemFound}`}>Cluster 2 (μ₂)</div>
        <div className={`${styles.vizElem} ${styles.vizWideElem}`} style={{ borderColor: 'var(--copper)' }}>Cluster 3 (μ₃)</div>
      </div>
      <p className={styles.vizNote}>
        {iteration === 1
          ? 'Iteration 1: Centroids initialized. Points assigned by Euclidean distance.'
          : `Iteration ${iteration}: Centroids recomputed to cluster means.`}
      </p>
      <div className={styles.vizControls}>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => setIteration((prev) => (prev % 3) + 1)}
        >
          Next Centroid Iteration
        </button>
      </div>
    </div>
  );
}

function NeuralNetworksViz() {
  const [stage, setStage] = useState(0);
  const stages = [
    'Input layer: x₁, x₂ fed into weighted connections',
    'Hidden layer: ReLU activation h = max(0, W₁·x + b₁)',
    'Output layer: Softmax probabilities ŷ = softmax(W₂·h + b₂)'
  ];

  return (
    <div className={styles.vizBody}>
      <div className={styles.vizLabel}>Multi-Layer Perceptron (Input → Hidden → Output)</div>
      <div className={styles.vizArrayRow}>
        <div className={`${styles.vizElem} ${styles.vizWideElem} ${stage === 0 ? styles.vizElemActive : ''}`}>
          x₁ x₂ (Input)
        </div>
        <span className={styles.vizArrow} aria-hidden="true">→</span>
        <div className={`${styles.vizElem} ${styles.vizWideElem} ${stage === 1 ? styles.vizElemActive : ''}`}>
          h₁ h₂ h₃ (ReLU)
        </div>
        <span className={styles.vizArrow} aria-hidden="true">→</span>
        <div className={`${styles.vizElem} ${styles.vizWideElem} ${stage === 2 ? styles.vizElemFound : ''}`}>
          ŷ (Softmax)
        </div>
      </div>
      <p className={styles.vizNote}>{stages[stage]}</p>
      <div className={styles.vizControls}>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => setStage((prev) => (prev + 1) % stages.length)}
        >
          Step Forward Pass
        </button>
      </div>
    </div>
  );
}

function ActivationFunctionsViz() {
  const fns = [
    {
      name: 'ReLU',
      formula: 'f(x) = max(0, x)',
      desc: 'ReLU: Eliminates vanishing gradient in positive domain. Fast to compute.'
    },
    {
      name: 'Sigmoid',
      formula: 'f(x) = 1 / (1 + e⁻ˣ)',
      desc: 'Sigmoid: Compresses inputs to (0, 1) probability range.'
    },
    {
      name: 'Tanh',
      formula: 'f(x) = (eˣ − e⁻ˣ) / (eˣ + e⁻ˣ)',
      desc: 'Tanh: Zero-centered output in (−1, 1) range.'
    }
  ];
  const [idx, setIdx] = useState(0);
  const current = fns[idx];

  return (
    <div className={styles.vizBody}>
      <div className={styles.vizLabel}>Activation Function Explorer</div>
      <div className={styles.vizFormula}>{current.formula}</div>
      <p className={styles.vizNote}>{current.desc}</p>
      <div className={styles.vizControls}>
        {fns.map((fn, i) => (
          <button
            key={fn.name}
            type="button"
            className={`btn btn-sm ${i === idx ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setIdx(i)}
            aria-pressed={i === idx}
          >
            {fn.name}
          </button>
        ))}
      </div>
    </div>
  );
}

function BackpropagationViz() {
  const [isBackward, setIsBackward] = useState(false);

  return (
    <div className={styles.vizBody}>
      <div className={styles.vizLabel}>Forward &amp; Backpropagation Gradient Flow</div>
      <div className={styles.vizArrayRow}>
        <div className={`${styles.vizElem} ${styles.vizWideElem} ${!isBackward ? styles.vizElemFound : ''}`}>
          Forward: Loss = L(y, ŷ)
        </div>
      </div>
      <div className={styles.vizArrayRow}>
        <div className={`${styles.vizElem} ${styles.vizWideElem} ${isBackward ? styles.vizElemActive : ''}`}>
          Backward: ∂L/∂W = ∂L/∂a · ∂a/∂z · ∂z/∂W
        </div>
      </div>
      <div className={styles.vizControls}>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => setIsBackward((prev) => !prev)}
        >
          {isBackward ? 'Show Forward Pass' : 'Compute Backward Gradients'}
        </button>
      </div>
    </div>
  );
}

function OverfittingViz() {
  const modes = [
    {
      label: 'Balanced Fit (Degree 2)',
      desc: 'Optimal generalization: Low training error and low validation test error.',
      variant: 'found'
    },
    {
      label: 'Overfitting (Degree 6 Polynomial)',
      desc: 'High variance: Captures training noise, fails on unseen test data.',
      variant: 'active'
    },
    {
      label: 'Underfitting (Degree 1 Linear)',
      desc: 'High bias: Model is too simple to capture the underlying pattern.',
      variant: 'base'
    }
  ];
  const [idx, setIdx] = useState(0);
  const current = modes[idx];

  return (
    <div className={styles.vizBody}>
      <div className={styles.vizLabel}>Bias-Variance Tradeoff Explorer</div>
      <div className={styles.vizArrayRow}>
        <div
          className={`${styles.vizElem} ${styles.vizWideElem} ${
            current.variant === 'found' ? styles.vizElemFound : current.variant === 'active' ? styles.vizElemActive : ''
          }`}
        >
          {current.label}
        </div>
      </div>
      <p className={styles.vizNote}>{current.desc}</p>
      <div className={styles.vizControls}>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => setIdx((prev) => (prev + 1) % modes.length)}
        >
          Cycle Fit (Underfit / Balanced / Overfit)
        </button>
      </div>
    </div>
  );
}

const VISUALIZER_MAP = {
  'binary-search': BinarySearchViz,
  arrays: ArraysViz,
  'linked-lists': LinkedListsViz,
  stack: StackViz,
  queue: QueueViz,
  recursion: RecursionViz,
  sorting: SortingViz,
  trees: TreesViz,
  graphs: GraphsViz,
  'dynamic-programming': DynamicProgrammingViz,
  'linear-regression': LinearRegressionViz,
  'logistic-regression': LogisticRegressionViz,
  classification: ClassificationViz,
  'kmeans-clustering': KMeansViz,
  'neural-networks': NeuralNetworksViz,
  'activation-functions': ActivationFunctionsViz,
  backpropagation: BackpropagationViz,
  overfitting: OverfittingViz
};

export function TopicVisualizer({ topic }) {
  const vizKey = topic?.workspace?.code?.viz || topic?.id;
  const [mountKey, setMountKey] = useState(0);

  useEffect(() => {
    setMountKey((k) => k + 1);
  }, [topic?.id]);

  const VizComponent = VISUALIZER_MAP[vizKey];

  return (
    <section className={styles.visualPanel} aria-label="Interactive Visualizer">
      <div className={styles.tabBar}>
        <span className={styles.visualHeaderLabel}>Interactive Visual Model</span>
      </div>
      <div className={styles.visualFrame} key={`${vizKey}-${mountKey}`}>
        {VizComponent ? (
          <VizComponent />
        ) : (
          <div className={styles.vizBody}>
            <div className={styles.vizLabel}>{topic?.title || 'Topic Overview'}</div>
            {(topic?.workspace?.sections || []).map((sec) => (
              <div key={sec.heading} className={styles.fallbackSection}>
                <h4>{sec.heading}</h4>
                <p>{sec.body}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
