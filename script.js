(() => {
  "use strict";

  const SIZE = 4;
  const STORAGE_KEY = "2048-game-state";
  const LEADERBOARD_KEY = "2048-leaderboard";
  const BEST_KEY = "2048-best-score";

  let board = [];
  let score = 0;
  let bestScore = 0;
  let history = [];
  let isGameOver = false;
  let tileIdCounter = 0;
  let tiles = new Map();

  const boardEl = document.getElementById("game-board");
  const scoreEl = document.getElementById("score");
  const bestScoreEl = document.getElementById("best-score");
  const gameOverEl = document.getElementById("game-over");
  const gameOverTitle = document.getElementById("game-over-title");
  const gameOverScore = document.getElementById("game-over-score");
  const saveForm = document.getElementById("save-form");
  const playerNameInput = document.getElementById("player-name");
  const btnSave = document.getElementById("btn-save");
  const savedMessage = document.getElementById("saved-message");
  const btnRestart = document.getElementById("btn-restart");
  const btnNew = document.getElementById("btn-new");
  const btnUndo = document.getElementById("btn-undo");
  const btnLeaderboard = document.getElementById("btn-leaderboard");
  const leaderboardModal = document.getElementById("leaderboard-modal");
  const btnCloseModal = document.getElementById("btn-close-modal");
  const leaderboardBody = document.getElementById("leaderboard-body");
  const emptyLeaderboard = document.getElementById("empty-leaderboard");

  function createEmptyBoard() {
    return Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
  }

  function cloneBoard(b) {
    return b.map((row) => row.slice());
  }

  function getEmptyCells(b) {
    const cells = [];
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        if (b[r][c] === 0) cells.push({ r, c });
      }
    }
    return cells;
  }

  function randomEmptyCell(b) {
    const empty = getEmptyCells(b);
    if (empty.length === 0) return null;
    return empty[Math.floor(Math.random() * empty.length)];
  }

  function getMetrics() {
    const style = getComputedStyle(document.documentElement);
    const gap = parseFloat(style.getPropertyValue("--gap")) || 10;
    const cellSize = parseFloat(style.getPropertyValue("--cell-size")) || 90;
    return { gap, cellSize };
  }

  function positionStyle(r, c) {
    const { gap, cellSize } = getMetrics();
    return {
      left: `${gap + c * (cellSize + gap)}px`,
      top: `${gap + r * (cellSize + gap)}px`,
    };
  }

  function tileClass(value) {
    if (value <= 8192) return `tile tile-${value}`;
    return "tile tile-super";
  }

  function slideLine(line) {
    const filtered = line.filter((v) => v !== 0);
    let scoreGained = 0;
    const result = [];
    const merges = [];

    for (let i = 0; i < filtered.length; i++) {
      if (i + 1 < filtered.length && filtered[i] === filtered[i + 1]) {
        const merged = filtered[i] * 2;
        result.push(merged);
        scoreGained += merged;
        merges.push(result.length - 1);
        i++;
      } else {
        result.push(filtered[i]);
      }
    }
    while (result.length < SIZE) result.push(0);
    return { line: result, scoreGained, merges };
  }

  function move(direction) {
    if (isGameOver) return false;

    const prevBoard = cloneBoard(board);
    const prevScore = score;
    let moved = false;
    let gained = 0;

    if (direction === "left") {
      for (let r = 0; r < SIZE; r++) {
        const { line, scoreGained } = slideLine(board[r]);
        if (!line.every((v, i) => v === board[r][i])) moved = true;
        board[r] = line;
        gained += scoreGained;
      }
    } else if (direction === "right") {
      for (let r = 0; r < SIZE; r++) {
        const reversed = board[r].slice().reverse();
        const { line, scoreGained } = slideLine(reversed);
        const newLine = line.reverse();
        if (!newLine.every((v, i) => v === board[r][i])) moved = true;
        board[r] = newLine;
        gained += scoreGained;
      }
    } else if (direction === "up") {
      for (let c = 0; c < SIZE; c++) {
        const col = [board[0][c], board[1][c], board[2][c], board[3][c]];
        const { line, scoreGained } = slideLine(col);
        for (let r = 0; r < SIZE; r++) {
          if (board[r][c] !== line[r]) moved = true;
          board[r][c] = line[r];
        }
        gained += scoreGained;
      }
    } else if (direction === "down") {
      for (let c = 0; c < SIZE; c++) {
        const col = [board[0][c], board[1][c], board[2][c], board[3][c]].reverse();
        const { line, scoreGained } = slideLine(col);
        const newCol = line.reverse();
        for (let r = 0; r < SIZE; r++) {
          if (board[r][c] !== newCol[r]) moved = true;
          board[r][c] = newCol[r];
        }
        gained += scoreGained;
      }
    }

    if (!moved) return false;

    history.push({ board: prevBoard, score: prevScore });
    if (history.length > 30) history.shift();

    score += gained;
    if (score > bestScore) {
      bestScore = score;
      localStorage.setItem(BEST_KEY, String(bestScore));
    }

    addRandomTile(board);
    if (getEmptyCells(board).length > 8 && Math.random() < 0.1) {
      addRandomTile(board);
    }

    syncTilesFromBoard(true);
    updateScoreUI();
    saveState();
    checkGameOver();
    return true;
  }

  function addRandomTile(b) {
    const cell = randomEmptyCell(b);
    if (!cell) return false;
    b[cell.r][cell.c] = Math.random() < 0.9 ? 2 : 4;
    return true;
  }

  function canMove() {
    if (getEmptyCells(board).length > 0) return true;
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const v = board[r][c];
        if (c + 1 < SIZE && board[r][c + 1] === v) return true;
        if (r + 1 < SIZE && board[r + 1][c] === v) return true;
      }
    }
    return false;
  }

  function checkGameOver() {
    if (!canMove()) {
      isGameOver = true;
      showGameOver();
      saveState();
    }
  }

  function syncTilesFromBoard(animateNew = false) {
    tiles.forEach((t) => t.el.remove());
    tiles.clear();

    if (boardEl.querySelectorAll(".cell").length === 0) {
      for (let i = 0; i < SIZE * SIZE; i++) {
        const cell = document.createElement("div");
        cell.className = "cell";
        boardEl.appendChild(cell);
      }
    }

    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const value = board[r][c];
        if (value === 0) continue;

        const id = ++tileIdCounter;
        const el = document.createElement("div");
        el.className = tileClass(value);
        el.textContent = value;
        const pos = positionStyle(r, c);
        el.style.left = pos.left;
        el.style.top = pos.top;

        boardEl.appendChild(el);
        tiles.set(id, { el, value, r, c });
      }
    }

    if (animateNew) {
      requestAnimationFrame(() => {
        tiles.forEach((t) => {
          t.el.classList.add("new");
          t.el.addEventListener(
            "animationend",
            () => t.el.classList.remove("new"),
            { once: true }
          );
        });
      });
    }

    btnUndo.disabled = history.length === 0 || isGameOver;
  }

  function updateScoreUI() {
    scoreEl.textContent = score;
    bestScoreEl.textContent = bestScore;
  }

  function updateUI() {
    updateScoreUI();
    syncTilesFromBoard(false);
  }

  function showGameOver() {
    gameOverTitle.textContent = "Игра окончена!";
    gameOverScore.innerHTML = `Ваш счёт: <strong>${score}</strong>`;
    saveForm.classList.remove("hidden");
    savedMessage.classList.add("hidden");
    playerNameInput.value = "";
    gameOverEl.classList.remove("hidden");
    document.body.classList.add("overlay-open");
    btnUndo.disabled = true;
  }

  function hideGameOver() {
    gameOverEl.classList.add("hidden");
    document.body.classList.remove("overlay-open");
  }

  function newGame() {
    board = createEmptyBoard();
    score = 0;
    history = [];
    isGameOver = false;
    hideGameOver();

    addRandomTile(board);
    addRandomTile(board);

    if (Math.random() < 0.3) addRandomTile(board);

    updateUI();
    saveState();
  }

  function undo() {
    if (history.length === 0 || isGameOver) return;
    const prev = history.pop();
    board = prev.board;
    score = prev.score;
    updateUI();
    saveState();
  }

  function saveScore() {
    const name = playerNameInput.value.trim();
    if (!name) {
      playerNameInput.focus();
      return;
    }

    const leaderboard = getLeaderboard();
    leaderboard.push({
      name: name.slice(0, 20),
      score,
      date: new Date().toISOString(),
    });
    leaderboard.sort((a, b) => b.score - a.score);
    localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(leaderboard.slice(0, 10)));

    saveForm.classList.add("hidden");
    savedMessage.classList.remove("hidden");
  }

  function getLeaderboard() {
    try {
      const data = localStorage.getItem(LEADERBOARD_KEY);
      return data ? JSON.parse(data) : [];
    } catch {
      return [];
    }
  }

  function showLeaderboard() {
    const list = getLeaderboard();
    leaderboardBody.innerHTML = "";

    if (list.length === 0) {
      emptyLeaderboard.classList.remove("hidden");
    } else {
      emptyLeaderboard.classList.add("hidden");
      list.forEach((entry, i) => {
        const tr = document.createElement("tr");
        const dateStr = new Date(entry.date).toLocaleDateString("ru-RU", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        });
        tr.innerHTML = `
          <td>${i + 1}</td>
          <td>${escapeHtml(entry.name)}</td>
          <td>${entry.score}</td>
          <td>${dateStr}</td>
        `;
        leaderboardBody.appendChild(tr);
      });
    }

    leaderboardModal.classList.remove("hidden");
    document.body.classList.add("modal-open");
  }

  function hideLeaderboard() {
    leaderboardModal.classList.add("hidden");
    document.body.classList.remove("modal-open");
  }

  function escapeHtml(str) {
    const d = document.createElement("div");
    d.textContent = str;
    return d.innerHTML;
  }

  function saveState() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          board,
          score,
          isGameOver,
          history: history.slice(-8),
        })
      );
    } catch (e) {
      console.warn("save failed", e);
    }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const state = JSON.parse(raw);
      if (!state.board || !Array.isArray(state.board) || state.board.length !== SIZE) return false;
      board = state.board;
      score = state.score || 0;
      isGameOver = !!state.isGameOver;
      history = Array.isArray(state.history) ? state.history : [];
      if (isGameOver) showGameOver();
      return true;
    } catch {
      return false;
    }
  }

  function loadBest() {
    try {
      const v = localStorage.getItem(BEST_KEY);
      bestScore = v ? parseInt(v, 10) || 0 : 0;
    } catch {
      bestScore = 0;
    }
  }

  const keyMap = {
    ArrowUp: "up",
    ArrowDown: "down",
    ArrowLeft: "left",
    ArrowRight: "right",
    w: "up",
    s: "down",
    a: "left",
    d: "right",
    W: "up",
    S: "down",
    A: "left",
    D: "right",
  };

  document.addEventListener("keydown", (e) => {
    if (!leaderboardModal.classList.contains("hidden")) return;
    const dir = keyMap[e.key];
    if (dir) {
      e.preventDefault();
      if (!isGameOver) move(dir);
    }
  });

  document.querySelectorAll(".mobile-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!isGameOver) move(btn.dataset.dir);
    });
  });

  let startX = 0,
    startY = 0;
  const THRESHOLD = 28;

  boardEl.addEventListener(
    "touchstart",
    (e) => {
      if (e.touches.length === 1) {
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
      }
    },
    { passive: true }
  );

  boardEl.addEventListener(
    "touchend",
    (e) => {
      if (isGameOver) return;
      const dx = e.changedTouches[0].clientX - startX;
      const dy = e.changedTouches[0].clientY - startY;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < THRESHOLD) return;
      if (Math.abs(dx) > Math.abs(dy)) {
        move(dx > 0 ? "right" : "left");
      } else {
        move(dy > 0 ? "down" : "up");
      }
    },
    { passive: true }
  );

  btnNew.addEventListener("click", newGame);
  btnUndo.addEventListener("click", undo);
  btnRestart.addEventListener("click", newGame);
  btnSave.addEventListener("click", saveScore);
  btnLeaderboard.addEventListener("click", showLeaderboard);
  btnCloseModal.addEventListener("click", hideLeaderboard);

  leaderboardModal.addEventListener("click", (e) => {
    if (e.target === leaderboardModal) hideLeaderboard();
  });

  playerNameInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") saveScore();
  });

  window.addEventListener("resize", () => {
    tiles.forEach((t) => {
      const pos = positionStyle(t.r, t.c);
      t.el.style.left = pos.left;
      t.el.style.top = pos.top;
    });
  });

  loadBest();
  if (!loadState()) {
    newGame();
  } else {
    updateUI();
  }
})();
