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
