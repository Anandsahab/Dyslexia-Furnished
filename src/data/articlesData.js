// src/data/articlesData.js
// Curated Reader Studio articles migrated from js/data.js, with topic-to-article ID
// mismatch resolution and full coverage for all 18 Library topics without duplicating content.

import { TOPICS_LIST, getTopicById } from './topicsData.js';

export const CORE_ARTICLES = {
  'binary-search': {
    title: 'Understanding Binary Search',
    category: 'Computer Science Core',
    desc: 'A fundamental algorithm that demonstrates the power of divide and conquer in computer science.',
    sections: [
      { id: 'intro', title: 'Introduction' },
      { id: 'how-it-works', title: 'How It Works' },
      { id: 'complexity', title: 'Time Complexity' },
      { id: 'implementation', title: 'Implementation Notes' }
    ],
    content: `
      <h2 id="intro">Introduction</h2>
      <p>In computer science, binary search, also known as half-interval search, logarithmic search, or binary chop, is a search algorithm that finds the position of a target value within a sorted array. Binary search compares the target value to the middle element of the array. If they are not equal, the half in which the target cannot lie is eliminated and the search continues on the remaining half.</p>
      <p>Binary search is one of the most important algorithms in computer science. It appears in countless applications — from database indexing to game development, from version control systems to machine learning hyperparameter tuning.</p>

      <h2 id="how-it-works">How It Works</h2>
      <p>The algorithm maintains two pointers, low and high, representing the current search interval. At each step, it computes the midpoint and compares the middle element to the target. If the target is smaller, the search continues in the left half; if larger, in the right half. This process repeats until the target is found or the interval is empty.</p>
      <p>Consider searching for the value 23 in the sorted array [2, 5, 8, 12, 16, 23, 38, 56, 72, 91]. The first midpoint is index 4 (value 16). Since 23 > 16, we discard the left half. The new midpoint is index 7 (value 56). Since 23 < 56, we search the left portion and find 23 at index 5.</p>

      <h2 id="complexity">Time Complexity</h2>
      <p>Binary search runs in logarithmic time in the worst case, making O(log n) comparisons, where n is the number of elements in the array. Each comparison eliminates half of the remaining elements. For an array of one million elements, binary search requires at most 20 comparisons — compared to up to one million for linear search.</p>
      <p>However, the array must be sorted first to apply binary search. The cost of sorting is O(n log n), which means binary search is most beneficial when searching the same dataset multiple times.</p>

      <h2 id="implementation">Implementation Notes</h2>
      <p>When implementing binary search, it is crucial to avoid integer overflow when calculating the midpoint. A naive implementation might calculate the middle index as (low + high) / 2. If the bounds are large enough, their sum could exceed the maximum representable integer. The safest approach is: mid = low + (high - low) / 2.</p>
      <p>There are numerous variations of binary search, including finding the first or last occurrence of a target, searching in rotated sorted arrays, and applying binary search on the answer space for optimization problems.</p>
    `
  },
  'dynamic-programming': {
    title: 'Introduction to Dynamic Programming',
    category: 'Algorithms',
    desc: 'A systematic method for solving complex problems by breaking them into overlapping subproblems.',
    sections: [
      { id: 'overview', title: 'Overview' },
      { id: 'memoization', title: 'Memoization vs Tabulation' },
      { id: 'classic-problems', title: 'Classic Problems' }
    ],
    content: `
      <h2 id="overview">Overview</h2>
      <p>Dynamic programming (DP) is both a mathematical optimization method and a computer programming method. It solves complex problems by breaking them down into simpler subproblems. It is applicable when subproblems overlap — that is, when the same subproblems are solved multiple times during the computation.</p>
      <p>Two key properties define a problem suitable for dynamic programming: optimal substructure (the optimal solution can be constructed from optimal solutions of subproblems) and overlapping subproblems (the same subproblems are solved repeatedly).</p>

      <h2 id="memoization">Memoization vs Tabulation</h2>
      <p>Memoization is a top-down approach where we use recursion and cache results of subproblems in a table. Tabulation is a bottom-up approach where we solve all smaller subproblems first and build up to the final answer. Both achieve the same time complexity but differ in space usage and implementation style.</p>
      <p>For the Fibonacci sequence, naive recursion recalculates fib(n-2) many times. With memoization, each fib(k) is computed exactly once, reducing time complexity from O(2^n) to O(n).</p>

      <h2 id="classic-problems">Classic Problems</h2>
      <p>Common DP problems include the knapsack problem, longest common subsequence, edit distance, coin change, and matrix chain multiplication. Each demonstrates how identifying the right subproblem structure leads to elegant, efficient solutions.</p>
      <p>The knapsack problem asks: given items with weights and values, select items to maximize total value without exceeding a weight capacity. The DP solution builds a table where dp[i][w] represents the maximum value using the first i items with capacity w.</p>
    `
  },
  'graph-traversal': {
    title: 'Graph Traversal: BFS and DFS',
    category: 'Graph Theory',
    desc: 'Two fundamental strategies for exploring graph structures in computer science.',
    sections: [
      { id: 'graphs', title: 'Graph Representations' },
      { id: 'bfs', title: 'Breadth-First Search' },
      { id: 'dfs', title: 'Depth-First Search' }
    ],
    content: `
      <h2 id="graphs">Graph Representations</h2>
      <p>Graphs can be represented using adjacency lists or adjacency matrices. An adjacency list stores, for each vertex, a list of its neighbors — efficient for sparse graphs. An adjacency matrix uses a 2D array where entry (i,j) indicates whether an edge exists between vertices i and j.</p>

      <h2 id="bfs">Breadth-First Search</h2>
      <p>BFS explores a graph level by level, starting from a source vertex. It uses a queue data structure: dequeue a vertex, process it, and enqueue all unvisited neighbors. BFS finds shortest paths in unweighted graphs and is used in social network analysis, web crawling, and GPS navigation.</p>
      <p>Time complexity is O(V + E) where V is the number of vertices and E is the number of edges, assuming adjacency list representation.</p>

      <h2 id="dfs">Depth-First Search</h2>
      <p>DFS explores as far as possible along each branch before backtracking. It uses a stack (or recursion). DFS is used for topological sorting, detecting cycles, finding connected components, and solving maze problems. Like BFS, it runs in O(V + E) time.</p>
    `
  },
  'sorting-algorithms': {
    title: 'Sorting Algorithms Compared',
    category: 'Algorithms',
    desc: 'A comparative study of major sorting algorithms and their practical trade-offs.',
    sections: [
      { id: 'comparison', title: 'Complexity Comparison' },
      { id: 'merge', title: 'Merge Sort' },
      { id: 'quick', title: 'Quicksort' }
    ],
    content: `
      <h2 id="comparison">Complexity Comparison</h2>
      <p>Sorting is one of the most studied problems in computer science. Merge sort, quicksort, and heap sort all achieve O(n log n) average time complexity, but differ in stability, space requirements, and cache performance.</p>

      <h2 id="merge">Merge Sort</h2>
      <p>Merge sort divides the array in half recursively, sorts each half, and merges the sorted halves. It guarantees O(n log n) in all cases and is stable, but requires O(n) auxiliary space. It performs well on linked lists and external sorting.</p>

      <h2 id="quick">Quicksort</h2>
      <p>Quicksort picks a pivot element, partitions the array so elements smaller than the pivot are on the left, and recursively sorts both partitions. Average case is O(n log n) with O(log n) space, but worst case degrades to O(n²) with poor pivot choices. In practice, quicksort is often the fastest due to excellent cache locality.</p>
    `
  },
  'neural-networks': {
    title: 'Neural Networks Fundamentals',
    category: 'Deep Learning',
    desc: 'Understanding the building blocks of modern artificial intelligence systems.',
    sections: [
      { id: 'perceptron', title: 'The Perceptron' },
      { id: 'activation', title: 'Activation Functions' },
      { id: 'training', title: 'Training with Backpropagation' }
    ],
    content: `
      <h2 id="perceptron">The Perceptron</h2>
      <p>A neural network is composed of layers of interconnected nodes called neurons. Each neuron computes a weighted sum of its inputs, adds a bias term, and passes the result through an activation function. The simplest unit is the perceptron — a single neuron that can learn linear decision boundaries.</p>
      <p>Stacking multiple layers creates a multi-layer perceptron (MLP), which can approximate any continuous function given sufficient neurons — this is the universal approximation theorem.</p>

      <h2 id="activation">Activation Functions</h2>
      <p>Activation functions introduce non-linearity, enabling networks to learn complex patterns. ReLU (Rectified Linear Unit) is the most common: f(x) = max(0, x). Sigmoid and tanh are used in output layers for classification and in LSTM gates. Softmax converts raw scores into probability distributions over classes.</p>

      <h2 id="training">Training with Backpropagation</h2>
      <p>Networks learn by minimizing a loss function that measures prediction error. Backpropagation computes gradients of the loss with respect to each weight using the chain rule, enabling gradient descent to update weights iteratively. Modern frameworks like PyTorch and TensorFlow automate this process through automatic differentiation.</p>
    `
  },
  'gradient-descent': {
    title: 'Gradient Descent Optimization',
    category: 'Machine Learning',
    desc: 'The optimization engine behind virtually every machine learning model.',
    sections: [
      { id: 'concept', title: 'The Core Idea' },
      { id: 'variants', title: 'Variants' },
      { id: 'learning-rate', title: 'Learning Rate' }
    ],
    content: `
      <h2 id="concept">The Core Idea</h2>
      <p>Gradient descent iteratively adjusts model parameters in the direction of steepest descent of the loss function. Imagine standing on a hilly landscape in fog — you feel the slope under your feet and take a step downhill. Repeat until you reach a valley (local minimum).</p>
      <p>Mathematically, each parameter θ is updated as: θ = θ - α · ∇L(θ), where α is the learning rate and ∇L(θ) is the gradient of the loss.</p>

      <h2 id="variants">Variants</h2>
      <p>Batch gradient descent uses the entire dataset for each update — accurate but slow. Stochastic gradient descent (SGD) uses one sample at a time — fast but noisy. Mini-batch SGD balances both, typically using 32–256 samples per batch. Adam and RMSprop are adaptive optimizers that adjust learning rates per parameter.</p>

      <h2 id="learning-rate">Learning Rate</h2>
      <p>The learning rate is the most important hyperparameter. Too large and training diverges; too small and convergence is painfully slow. Learning rate schedules — step decay, cosine annealing, warm restarts — help navigate the loss landscape effectively.</p>
    `
  },
  'transformers': {
    title: 'Transformer Architecture Explained',
    category: 'NLP',
    desc: 'The architecture revolutionizing natural language processing and beyond.',
    sections: [
      { id: 'attention', title: 'Self-Attention' },
      { id: 'architecture', title: 'Encoder-Decoder Structure' },
      { id: 'impact', title: 'Impact and Applications' }
    ],
    content: `
      <h2 id="attention">Self-Attention</h2>
      <p>The key innovation of transformers is the self-attention mechanism. For each token in a sequence, self-attention computes a weighted sum of all other tokens, where weights indicate relevance. This allows the model to capture relationships regardless of distance — "The animal didn't cross the street because it was too tired" correctly links "it" to "animal."</p>
      <p>Multi-head attention runs several attention operations in parallel, each learning different relationship types — syntactic, semantic, positional.</p>

      <h2 id="architecture">Encoder-Decoder Structure</h2>
      <p>The original transformer uses an encoder stack (processes input) and decoder stack (generates output). BERT uses only the encoder for understanding tasks. GPT uses only the decoder for generation. Both rely on positional encodings to inject sequence order information, since attention itself is permutation-invariant.</p>

      <h2 id="impact">Impact and Applications</h2>
      <p>Transformers have become the dominant architecture in NLP and are expanding into computer vision (ViT), protein folding (AlphaFold), and code generation. Their ability to parallelize training on modern hardware makes them scalable to billions of parameters.</p>
    `
  },
  'decision-trees': {
    title: 'Decision Trees and Random Forests',
    category: 'Machine Learning',
    desc: 'Interpretable tree-based models and their powerful ensemble extensions.',
    sections: [
      { id: 'trees', title: 'Decision Trees' },
      { id: 'splitting', title: 'Splitting Criteria' },
      { id: 'forests', title: 'Random Forests' }
    ],
    content: `
      <h2 id="trees">Decision Trees</h2>
      <p>A decision tree recursively splits the feature space using simple rules. Each internal node tests a feature threshold; each leaf node predicts a class or value. Trees are highly interpretable — you can trace the exact path that led to any prediction.</p>

      <h2 id="splitting">Splitting Criteria</h2>
      <p>For classification, splits maximize information gain (reduction in entropy) or minimize Gini impurity. For regression, splits minimize variance within child nodes. Pruning prevents overfitting by removing branches that don't improve validation performance.</p>

      <h2 id="forests">Random Forests</h2>
      <p>Random forests build many decision trees on bootstrapped samples of the data, each considering a random subset of features at each split. Predictions are aggregated by majority vote (classification) or averaging (regression). This reduces variance and typically outperforms single trees significantly.</p>
    `
  }
};

// Explicit mapping fixing legacy ID mismatches between Library topics and Reader articles
export const TOPIC_TO_ARTICLE_ID = {
  sorting: 'sorting-algorithms',
  graphs: 'graph-traversal',
  clustering: 'kmeans-clustering'
};

export const ARTICLE_TO_TOPIC_ID = {
  'sorting-algorithms': 'sorting',
  'graph-traversal': 'graphs'
};

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function slugifyHeading(heading, index) {
  const slug = String(heading || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || `section-${index + 1}`;
}

function buildArticleFromTopic(topic) {
  if (!topic || !topic.workspace || !Array.isArray(topic.workspace.sections)) {
    return null;
  }

  const sections = topic.workspace.sections.map((sec, idx) => ({
    id: slugifyHeading(sec.heading, idx),
    title: sec.heading
  }));

  const htmlParts = topic.workspace.sections.map((sec, idx) => {
    const secId = sections[idx].id;
    return `<h2 id="${secId}">${escapeHtml(sec.heading)}</h2>\n<p>${escapeHtml(sec.body)}</p>`;
  });

  if (topic.workspace.complexity) {
    htmlParts.unshift(`<p><strong>Complexity:</strong> ${escapeHtml(topic.workspace.complexity)}</p>`);
  }

  return {
    id: topic.id,
    topicId: topic.id,
    title: topic.title,
    category: topic.category,
    subcategory: topic.subcategory,
    readTime: topic.readTime,
    desc: topic.desc,
    sections,
    content: htmlParts.join('\n\n')
  };
}

/**
 * Resolve any topic ID or legacy article ID to a normalized Reader article.
 * Guarantees every one of the 18 Library topics loads its corresponding article.
 */
export function resolveArticleId(id) {
  if (!id) return null;
  if (CORE_ARTICLES[id]) return id;
  if (TOPIC_TO_ARTICLE_ID[id] && CORE_ARTICLES[TOPIC_TO_ARTICLE_ID[id]]) {
    return TOPIC_TO_ARTICLE_ID[id];
  }
  if (id === 'clustering') return 'kmeans-clustering';
  return id;
}

export function getArticleById(id) {
  if (!id) return null;

  // 1. Direct match in migrated core articles
  if (CORE_ARTICLES[id]) {
    const topicId = ARTICLE_TO_TOPIC_ID[id] || id;
    return {
      id,
      topicId,
      canonicalArticleId: id,
      ...CORE_ARTICLES[id]
    };
  }

  // 2. Topic-to-article mapped match (e.g. 'sorting' -> 'sorting-algorithms', 'graphs' -> 'graph-traversal')
  const mappedArticleId = TOPIC_TO_ARTICLE_ID[id];
  if (mappedArticleId && CORE_ARTICLES[mappedArticleId]) {
    const topic = getTopicById(id);
    return {
      id,
      topicId: id,
      canonicalArticleId: mappedArticleId,
      ...CORE_ARTICLES[mappedArticleId],
      ...(topic ? { readTime: topic.readTime } : {})
    };
  }

  // 3. Derive structured Reader article directly from existing Library topic sections
  const normalizedTopicId = id === 'clustering' ? 'kmeans-clustering' : id;
  const topic = getTopicById(normalizedTopicId);
  if (topic) {
    return buildArticleFromTopic(topic);
  }

  return null;
}

export function getAllArticles() {
  const result = [];
  const includedIds = new Set();

  for (const topic of TOPICS_LIST) {
    const article = getArticleById(topic.id);
    if (article) {
      result.push(article);
      includedIds.add(topic.id);
      if (article.canonicalArticleId) {
        includedIds.add(article.canonicalArticleId);
      }
    }
  }

  for (const [articleId, articleData] of Object.entries(CORE_ARTICLES)) {
    if (!includedIds.has(articleId)) {
      result.push({
        id: articleId,
        topicId: ARTICLE_TO_TOPIC_ID[articleId] || articleId,
        canonicalArticleId: articleId,
        ...articleData
      });
    }
  }

  return result;
}
