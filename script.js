// Target skor kemenangan domino
const TARGET = 101;
const ERROR_INVALID_SCORE = 'Skor harus berupa angka bulat, 0 atau lebih.';

// Satu objek state utama untuk seluruh aplikasi
const state = {
  players: ['Pemain 1', 'Pemain 2', 'Pemain 3', 'Pemain 4'],
  rounds: [],
  wins: { a: 0, b: 0 }
};

// Status sementara antarmuka (mode edit, modal, aksesibilitas fokus, dan kalkulator)
let editingIndex = null;
let editError = '';
let pendingFocusEditField = null;
let winnerModalDismissed = false;
let resetConfirmOpen = false;
let wasWinnerModalOpen = false;
let wasResetModalOpen = false;
let lastFocusBeforeWinner = null;
let lastFocusBeforeReset = null;
let calcExpr = '';
let calcError = '';
let calcJustEvaluated = false;
let calcOpen = false;
const lastRenderedTotals = { a: 0, b: 0 };

const playerInputs = [
  document.getElementById('player0'),
  document.getElementById('player1'),
  document.getElementById('player2'),
  document.getElementById('player3')
];

const winsALabelEl = document.getElementById('winsALabel');
const winsBLabelEl = document.getElementById('winsBLabel');
const winsAPipsEl = document.getElementById('winsAPips');
const winsBPipsEl = document.getElementById('winsBPips');
const winsAEl = document.getElementById('winsA');
const winsBEl = document.getElementById('winsB');
const resetAllBtn = document.getElementById('resetAllBtn');
const teamANameEl = document.getElementById('teamAName');
const teamBNameEl = document.getElementById('teamBName');
const scoreALabelEl = document.getElementById('scoreALabel');
const scoreBLabelEl = document.getElementById('scoreBLabel');
const roundsBodyEl = document.getElementById('roundsBody');
const totalAEl = document.getElementById('totalA');
const totalBEl = document.getElementById('totalB');
const remainingAEl = document.getElementById('remainingA');
const remainingBEl = document.getElementById('remainingB');
const undoLastBtn = document.getElementById('undoLastBtn');
const addRoundForm = document.getElementById('addRoundForm');
const scoreAInput = document.getElementById('scoreAInput');
const scoreBInput = document.getElementById('scoreBInput');
const errorAEl = document.getElementById('errorA');
const errorBEl = document.getElementById('errorB');
const winnerModalEl = document.getElementById('winnerModal');
const winnerMessageEl = document.getElementById('winnerMessage');
const newGameBtn = document.getElementById('newGameBtn');
const dismissWinnerBtn = document.getElementById('dismissWinnerBtn');
const resetModalEl = document.getElementById('resetModal');
const cancelResetBtn = document.getElementById('cancelResetBtn');
const confirmResetBtn = document.getElementById('confirmResetBtn');
const calcToggleBtn = document.getElementById('calcToggleBtn');
const calcBackdropEl = document.getElementById('calcBackdrop');
const calcPanelEl = document.getElementById('calcPanel');
const calcCloseBtn = document.getElementById('calcCloseBtn');
const calcDisplayEl = document.getElementById('calcDisplay');
const fillTeamABtn = document.getElementById('fillTeamABtn');
const fillTeamBBtn = document.getElementById('fillTeamBBtn');

// Memindahkan fokus secara aman ke elemen target
function focusSafe(el) {
  if (el && typeof el.focus === 'function') {
    el.focus();
  }
}

// Memecah ekspresi kalkulator menjadi token angka dan operator
function tokenizeCalcExpr(expr) {
  const tokens = [];
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];
    const expectUnaryMinus = ch === '-' && (tokens.length === 0 || typeof tokens[tokens.length - 1] === 'string');

    if (expectUnaryMinus || (ch >= '0' && ch <= '9')) {
      let numStr = ch;
      i += 1;
      while (i < expr.length && ((expr[i] >= '0' && expr[i] <= '9') || expr[i] === '.')) {
        numStr += expr[i];
        i += 1;
      }
      tokens.push(Number(numStr));
    } else if (ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      tokens.push(ch);
      i += 1;
    } else {
      i += 1;
    }
  }

  return tokens;
}

// Menghitung ekspresi kalkulator sesuai urutan operasi (× dan ÷ lebih dulu daripada + dan −)
function calcEvaluate() {
  if (calcError) {
    return null;
  }

  const cleaned = calcExpr.replace(/[+\-*/]+$/, '');
  if (cleaned === '' || cleaned === '-') {
    calcExpr = '0';
    calcJustEvaluated = true;
    renderCalc();
    return 0;
  }

  const tokens = tokenizeCalcExpr(cleaned);
  if (tokens.length === 0 || typeof tokens[0] !== 'number' || Number.isNaN(tokens[0])) {
    return null;
  }

  // Tahap 1: selesaikan perkalian dan pembagian dari kiri ke kanan
  const afterMulDiv = [tokens[0]];
  for (let i = 1; i < tokens.length; i += 2) {
    const op = tokens[i];
    const nextVal = tokens[i + 1];
    if (typeof nextVal !== 'number' || Number.isNaN(nextVal)) break;

    if (op === '*') {
      afterMulDiv[afterMulDiv.length - 1] *= nextVal;
    } else if (op === '/') {
      if (nextVal === 0) {
        calcError = 'Tidak bisa dibagi 0';
        calcExpr = '';
        calcJustEvaluated = false;
        renderCalc();
        return null;
      }
      afterMulDiv[afterMulDiv.length - 1] /= nextVal;
    } else {
      afterMulDiv.push(op, nextVal);
    }
  }

  // Tahap 2: selesaikan penjumlahan dan pengurangan dari kiri ke kanan
  let result = afterMulDiv[0];
  for (let i = 1; i < afterMulDiv.length; i += 2) {
    const op = afterMulDiv[i];
    const nextVal = afterMulDiv[i + 1];
    if (op === '+') {
      result += nextVal;
    } else if (op === '-') {
      result -= nextVal;
    }
  }

  result = Number.isInteger(result) ? result : Number(result.toFixed(6));
  calcExpr = String(result);
  calcJustEvaluated = true;
  renderCalc();
  return result;
}

// Memproses input tombol atau keyboard ke kalkulator
function calcInput(value) {
  const normalized = value === '−' ? '-' : value === '×' ? '*' : value === '÷' ? '/' : value;

  if (normalized === 'C') {
    calcExpr = '';
    calcError = '';
    calcJustEvaluated = false;
    renderCalc();
    return;
  }

  if (normalized === 'backspace' || normalized === '⌫') {
    if (calcError || calcJustEvaluated) {
      calcError = '';
      calcExpr = '';
      calcJustEvaluated = false;
    } else {
      calcExpr = calcExpr.slice(0, -1);
    }
    renderCalc();
    return;
  }

  if (normalized === '=') {
    calcEvaluate();
    return;
  }

  if (/^\d+$/.test(normalized)) {
    if (calcError) {
      calcError = '';
      calcExpr = '';
    }
    if (calcJustEvaluated) {
      calcExpr = '';
      calcJustEvaluated = false;
    }

    for (let i = 0; i < normalized.length; i += 1) {
      const digit = normalized[i];
      if (calcExpr === '0') {
        calcExpr = digit;
      } else if (/[+\-*/]0$/.test(calcExpr)) {
        calcExpr = calcExpr.slice(0, -1) + digit;
      } else {
        calcExpr += digit;
      }
    }
    renderCalc();
    return;
  }

  if (normalized === '+' || normalized === '-' || normalized === '*' || normalized === '/') {
    if (calcError) {
      calcError = '';
      calcExpr = '';
      renderCalc();
      return;
    }

    calcJustEvaluated = false;
    if (calcExpr === '') {
      if (normalized === '-') {
        calcExpr = '-';
      }
    } else if (calcExpr === '-') {
      if (normalized !== '-') {
        return;
      }
    } else if (/[+\-*/]$/.test(calcExpr)) {
      calcExpr = calcExpr.slice(0, -1) + normalized;
    } else {
      calcExpr += normalized;
    }
    renderCalc();
  }
}

// Merender tampilan kalkulator dan status buka/tutup bottom sheet di HP
function renderCalc() {
  if (calcError) {
    calcDisplayEl.textContent = calcError;
    calcDisplayEl.classList.add('error');
  } else {
    const prettyExpr = calcExpr
      .replace(/\*/g, '×')
      .replace(/\//g, '÷')
      .replace(/-/g, '−');
    calcDisplayEl.textContent = prettyExpr || '0';
    calcDisplayEl.classList.remove('error');
  }

  if (calcOpen) {
    calcBackdropEl.classList.add('open');
    calcPanelEl.classList.add('open');
  } else {
    calcBackdropEl.classList.remove('open');
    calcPanelEl.classList.remove('open');
  }
  calcToggleBtn.setAttribute('aria-expanded', calcOpen ? 'true' : 'false');
}

// Menyalin hasil kalkulator ke input skor tim yang dipilih
function fillScoreFromCalc(team) {
  if (calcError) {
    return;
  }

  if (calcExpr !== '') {
    const evaluated = calcEvaluate();
    if (evaluated === null) {
      return;
    }
  }

  const resultText = calcExpr === '' ? '0' : calcExpr;
  if (team === 'a') {
    scoreAInput.value = resultText;
    scoreAInput.setAttribute('aria-invalid', 'false');
    errorAEl.textContent = '';
  } else {
    scoreBInput.value = resultText;
    scoreBInput.setAttribute('aria-invalid', 'false');
    errorBEl.textContent = '';
  }

  calcOpen = false;
  renderCalc();
  focusSafe(team === 'a' ? scoreAInput : scoreBInput);
}

// Validasi input skor: kosong dihitung 0, selain itu harus bilangan bulat >= 0
function parseScore(raw) {
  const trimmed = String(raw).trim();
  if (trimmed === '') {
    return { valid: true, value: 0 };
  }
  if (/^\d+$/.test(trimmed)) {
    return { valid: true, value: Number(trimmed) };
  }
  return { valid: false, error: ERROR_INVALID_SCORE };
}

// Membentuk nama tim dari gabungan dua nama pemain
function getTeamName(index1, index2, fallback1, fallback2) {
  const p1 = state.players[index1].trim() || fallback1;
  const p2 = state.players[index2].trim() || fallback2;
  return `${p1} & ${p2}`;
}

// Menghitung total skor masing-masing tim dari seluruh ronde
function getTotals() {
  return state.rounds.reduce(
    function (acc, round) {
      acc.a += round.a;
      acc.b += round.b;
      return acc;
    },
    { a: 0, b: 0 }
  );
}

// Menentukan pemenang babak berdasarkan total skor dan TARGET
function checkWinner() {
  const totals = getTotals();
  const aReached = totals.a >= TARGET;
  const bReached = totals.b >= TARGET;

  if (!aReached && !bReached) {
    return null;
  }

  // Jika kedua tim >= TARGET pada ronde yang sama, pemenang adalah skor lebih tinggi; jika seri, lanjut
  if (aReached && bReached) {
    if (totals.a === totals.b) {
      return null;
    }
    return totals.a > totals.b ? 'a' : 'b';
  }

  return aReached ? 'a' : 'b';
}

// Menambahkan ronde baru ke state lalu merender ulang UI
function addRound(a, b) {
  state.rounds.push({ a: a, b: b });
  winnerModalDismissed = false;
  render();
}

// Mengubah skor ronde pada indeks tertentu lalu merender ulang UI
function editRound(index, a, b) {
  if (index < 0 || index >= state.rounds.length) return;
  state.rounds[index] = { a: a, b: b };
  editingIndex = null;
  editError = '';
  winnerModalDismissed = false;
  render();
}

// Menghapus ronde pada indeks tertentu lalu merender ulang UI
function deleteRound(index) {
  if (index < 0 || index >= state.rounds.length) return;
  state.rounds.splice(index, 1);

  // Sesuaikan indeks edit jika ronde sedang diedit atau berada setelah ronde yang dihapus
  if (editingIndex === index) {
    editingIndex = null;
    editError = '';
  } else if (editingIndex !== null && editingIndex > index) {
    editingIndex -= 1;
  }

  winnerModalDismissed = false;
  render();
}

// Menambah poin babak pemenang dan mengosongkan skor ronde tanpa mereset nama dan poin babak
function startNewGame() {
  const winner = checkWinner();
  if (winner === 'a') {
    state.wins.a += 1;
  } else if (winner === 'b') {
    state.wins.b += 1;
  }

  state.rounds = [];
  editingIndex = null;
  editError = '';
  winnerModalDismissed = false;
  scoreAInput.value = '';
  scoreBInput.value = '';
  scoreAInput.setAttribute('aria-invalid', 'false');
  scoreBInput.setAttribute('aria-invalid', 'false');
  errorAEl.textContent = '';
  errorBEl.textContent = '';
  render();
}

// Mereset semua poin babak dan skor ronde (nama pemain tetap dipertahankan)
function resetAll() {
  state.rounds = [];
  state.wins = { a: 0, b: 0 };
  editingIndex = null;
  editError = '';
  winnerModalDismissed = false;
  resetConfirmOpen = false;
  scoreAInput.value = '';
  scoreBInput.value = '';
  scoreAInput.setAttribute('aria-invalid', 'false');
  scoreBInput.setAttribute('aria-invalid', 'false');
  errorAEl.textContent = '';
  errorBEl.textContent = '';
  render();
}

// Merender titik pip poin babak pada batu domino (minimal 6 slot pip)
function renderWinPips(container, count) {
  if (!container) return;
  container.innerHTML = '';
  const totalSlots = Math.max(6, count);
  for (let i = 0; i < totalSlots; i += 1) {
    const pip = document.createElement('span');
    pip.className = i < count ? 'pip filled' : 'pip';
    container.appendChild(pip);
  }
}

// Merender seluruh antarmuka berdasarkan state saat ini
function render() {
  // Sinkronkan input nama pemain tanpa mengganggu fokus mengetik
  playerInputs.forEach(function (input, idx) {
    if (document.activeElement !== input) {
      input.value = state.players[idx];
    }
  });

  const teamAName = getTeamName(0, 1, 'Pemain 1', 'Pemain 2');
  const teamBName = getTeamName(2, 3, 'Pemain 3', 'Pemain 4');
  winsALabelEl.textContent = teamAName;
  winsBLabelEl.textContent = teamBName;
  winsAEl.textContent = String(state.wins.a);
  winsBEl.textContent = String(state.wins.b);
  renderWinPips(winsAPipsEl, state.wins.a);
  renderWinPips(winsBPipsEl, state.wins.b);
  teamANameEl.textContent = teamAName;
  teamBNameEl.textContent = teamBName;
  scoreALabelEl.textContent = 'Skor ' + teamAName;
  scoreBLabelEl.textContent = 'Skor ' + teamBName;

  // Render daftar ronde
  roundsBodyEl.innerHTML = '';

  if (state.rounds.length === 0) {
    const emptyRow = document.createElement('tr');
    const emptyCell = document.createElement('td');
    emptyCell.colSpan = 4;
    emptyCell.className = 'empty-row';
    emptyCell.textContent = 'Belum ada ronde. Masukkan skor di bawah lalu tekan Simpan ronde.';
    emptyRow.appendChild(emptyCell);
    roundsBodyEl.appendChild(emptyRow);
  } else {
    state.rounds.forEach(function (round, index) {
      const tr = document.createElement('tr');

      const roundCell = document.createElement('td');
      roundCell.textContent = 'Ronde ' + (index + 1);
      tr.appendChild(roundCell);

      if (editingIndex === index) {
        // Mode edit langsung di baris ronde dengan label terhubung dan aria-invalid
        const cellA = document.createElement('td');
        const labelA = document.createElement('label');
        labelA.className = 'sr-only';
        labelA.setAttribute('for', 'editScoreA');
        labelA.textContent = 'Skor Tim A ronde ' + (index + 1);
        const inputA = document.createElement('input');
        inputA.type = 'text';
        inputA.id = 'editScoreA';
        inputA.inputMode = 'numeric';
        inputA.value = String(round.a);
        inputA.setAttribute('aria-invalid', editError ? 'true' : 'false');
        if (editError) {
          inputA.setAttribute('aria-describedby', 'editErrorMsg');
        }
        cellA.appendChild(labelA);
        cellA.appendChild(inputA);

        const cellB = document.createElement('td');
        const labelB = document.createElement('label');
        labelB.className = 'sr-only';
        labelB.setAttribute('for', 'editScoreB');
        labelB.textContent = 'Skor Tim B ronde ' + (index + 1);
        const inputB = document.createElement('input');
        inputB.type = 'text';
        inputB.id = 'editScoreB';
        inputB.inputMode = 'numeric';
        inputB.value = String(round.b);
        inputB.setAttribute('aria-invalid', editError ? 'true' : 'false');
        if (editError) {
          inputB.setAttribute('aria-describedby', 'editErrorMsg');
        }
        cellB.appendChild(labelB);
        cellB.appendChild(inputB);

        const actionCell = document.createElement('td');
        const actionsWrap = document.createElement('div');
        actionsWrap.className = 'row-actions';

        const saveInlineEdit = function () {
          const parsedA = parseScore(inputA.value);
          const parsedB = parseScore(inputB.value);
          if (!parsedA.valid || !parsedB.valid) {
            editError = ERROR_INVALID_SCORE;
            pendingFocusEditField = !parsedA.valid ? 'a' : 'b';
            render();
            return;
          }
          editRound(index, parsedA.value, parsedB.value);
        };

        const cancelInlineEdit = function () {
          editingIndex = null;
          editError = '';
          pendingFocusEditField = null;
          render();
        };

        [inputA, inputB].forEach(function (inp) {
          inp.addEventListener('keydown', function (event) {
            if (event.key === 'Enter') {
              event.preventDefault();
              saveInlineEdit();
            } else if (event.key === 'Escape') {
              event.preventDefault();
              cancelInlineEdit();
            }
          });
        });

        const saveBtn = document.createElement('button');
        saveBtn.type = 'button';
        saveBtn.className = 'btn-sm';
        saveBtn.textContent = 'Simpan';
        saveBtn.addEventListener('click', saveInlineEdit);

        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'btn-sm';
        cancelBtn.textContent = 'Batal';
        cancelBtn.addEventListener('click', cancelInlineEdit);

        actionsWrap.appendChild(saveBtn);
        actionsWrap.appendChild(cancelBtn);
        actionCell.appendChild(actionsWrap);

        tr.appendChild(cellA);
        tr.appendChild(cellB);
        tr.appendChild(actionCell);
        roundsBodyEl.appendChild(tr);

        // Tampilkan pesan error validasi di bawah input jika edit gagal
        if (editError) {
          const errRow = document.createElement('tr');
          const errCell = document.createElement('td');
          errCell.id = 'editErrorMsg';
          errCell.colSpan = 4;
          errCell.className = 'edit-error';
          errCell.setAttribute('role', 'alert');
          errCell.textContent = editError;
          errRow.appendChild(errCell);
          roundsBodyEl.appendChild(errRow);
        }

        if (pendingFocusEditField === 'a') {
          pendingFocusEditField = null;
          focusSafe(inputA);
        } else if (pendingFocusEditField === 'b') {
          pendingFocusEditField = null;
          focusSafe(inputB);
        }
      } else {
        // Tampilan normal baris ronde
        const cellA = document.createElement('td');
        cellA.textContent = String(round.a);

        const cellB = document.createElement('td');
        cellB.textContent = String(round.b);

        const actionCell = document.createElement('td');
        const actionsWrap = document.createElement('div');
        actionsWrap.className = 'row-actions';

        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'btn-sm';
        editBtn.textContent = 'Edit';
        editBtn.setAttribute('aria-label', 'Edit ronde ' + (index + 1));
        editBtn.addEventListener('click', function () {
          editingIndex = index;
          editError = '';
          pendingFocusEditField = 'a';
          render();
        });

        const deleteBtn = document.createElement('button');
        deleteBtn.type = 'button';
        deleteBtn.className = 'btn-sm btn-danger';
        deleteBtn.textContent = 'Hapus';
        deleteBtn.setAttribute('aria-label', 'Hapus ronde ' + (index + 1));
        deleteBtn.addEventListener('click', function () {
          deleteRound(index);
        });

        actionsWrap.appendChild(editBtn);
        actionsWrap.appendChild(deleteBtn);
        actionCell.appendChild(actionsWrap);

        tr.appendChild(cellA);
        tr.appendChild(cellB);
        tr.appendChild(actionCell);
        roundsBodyEl.appendChild(tr);
      }
    });
  }

  // Perbarui total skor dan sisa poin menuju TARGET
  const totals = getTotals();
  totalAEl.textContent = String(totals.a);
  totalBEl.textContent = String(totals.b);

  if (totals.a !== lastRenderedTotals.a) {
    totalAEl.classList.remove('score-pop');
    void totalAEl.offsetWidth;
    totalAEl.classList.add('score-pop');
    lastRenderedTotals.a = totals.a;
  }
  if (totals.b !== lastRenderedTotals.b) {
    totalBEl.classList.remove('score-pop');
    void totalBEl.offsetWidth;
    totalBEl.classList.add('score-pop');
    lastRenderedTotals.b = totals.b;
  }

  const remA = Math.max(0, TARGET - totals.a);
  const remB = Math.max(0, TARGET - totals.b);
  remainingAEl.textContent = 'Sisa ' + remA + ' lagi';
  remainingBEl.textContent = 'Sisa ' + remB + ' lagi';

  // Nonaktifkan tombol batalkan ronde terakhir jika belum ada ronde
  undoLastBtn.disabled = state.rounds.length === 0;

  // Perbarui modal pemenang babak beserta manajemen fokus
  const winner = checkWinner();
  const shouldShowWinner = Boolean(winner && !winnerModalDismissed);
  if (shouldShowWinner) {
    const winnerTeamName = winner === 'a' ? teamAName : teamBName;
    const winnerScore = winner === 'a' ? totals.a : totals.b;
    winnerMessageEl.textContent = winnerTeamName + ' menang babak ini dengan ' + winnerScore + ' poin';
    winnerModalEl.classList.remove('hidden');
    if (!wasWinnerModalOpen) {
      lastFocusBeforeWinner = document.activeElement;
      focusSafe(newGameBtn);
    }
  } else {
    winnerModalEl.classList.add('hidden');
    if (wasWinnerModalOpen) {
      focusSafe(lastFocusBeforeWinner || scoreAInput);
      lastFocusBeforeWinner = null;
    }
  }
  wasWinnerModalOpen = shouldShowWinner;

  // Perbarui modal konfirmasi reset semua beserta manajemen fokus
  if (resetConfirmOpen) {
    resetModalEl.classList.remove('hidden');
    if (!wasResetModalOpen) {
      lastFocusBeforeReset = document.activeElement;
      focusSafe(cancelResetBtn);
    }
  } else {
    resetModalEl.classList.add('hidden');
    if (wasResetModalOpen) {
      focusSafe(lastFocusBeforeReset || resetAllBtn);
      lastFocusBeforeReset = null;
    }
  }
  wasResetModalOpen = resetConfirmOpen;

  // Perbarui tampilan kalkulator
  renderCalc();
}

// Event listener perubahan nama pemain
playerInputs.forEach(function (input, idx) {
  input.addEventListener('input', function () {
    state.players[idx] = input.value;
    render();
  });
});

// Event listener form tambah ronde
addRoundForm.addEventListener('submit', function (event) {
  event.preventDefault();

  const parsedA = parseScore(scoreAInput.value);
  const parsedB = parseScore(scoreBInput.value);

  errorAEl.textContent = parsedA.valid ? '' : parsedA.error;
  errorBEl.textContent = parsedB.valid ? '' : parsedB.error;
  scoreAInput.setAttribute('aria-invalid', parsedA.valid ? 'false' : 'true');
  scoreBInput.setAttribute('aria-invalid', parsedB.valid ? 'false' : 'true');

  if (!parsedA.valid || !parsedB.valid) {
    focusSafe(!parsedA.valid ? scoreAInput : scoreBInput);
    return;
  }

  addRound(parsedA.value, parsedB.value);
  scoreAInput.value = '';
  scoreBInput.value = '';
  scoreAInput.setAttribute('aria-invalid', 'false');
  scoreBInput.setAttribute('aria-invalid', 'false');
  errorAEl.textContent = '';
  errorBEl.textContent = '';
  if (!wasWinnerModalOpen) {
    focusSafe(scoreAInput);
  }
});

// Event listener tombol batalkan ronde terakhir
undoLastBtn.addEventListener('click', function () {
  if (state.rounds.length > 0) {
    deleteRound(state.rounds.length - 1);
  }
});

// Event listener modal pemenang babak
newGameBtn.addEventListener('click', function () {
  startNewGame();
});

dismissWinnerBtn.addEventListener('click', function () {
  winnerModalDismissed = true;
  render();
});

// Event listener tombol dan modal reset semua
resetAllBtn.addEventListener('click', function () {
  resetConfirmOpen = true;
  render();
});

cancelResetBtn.addEventListener('click', function () {
  resetConfirmOpen = false;
  render();
});

confirmResetBtn.addEventListener('click', function () {
  resetAll();
});

// Manajemen keyboard global untuk modal (Escape menutup modal, Tab terjebak di dalam modal)
if (typeof document.addEventListener === 'function') {
  document.addEventListener('keydown', function (event) {
    if (wasResetModalOpen) {
      if (event.key === 'Escape') {
        event.preventDefault();
        resetConfirmOpen = false;
        render();
      } else if (event.key === 'Tab') {
        const modalButtons = [cancelResetBtn, confirmResetBtn];
        if (event.shiftKey && document.activeElement === modalButtons[0]) {
          event.preventDefault();
          focusSafe(modalButtons[1]);
        } else if (!event.shiftKey && document.activeElement === modalButtons[1]) {
          event.preventDefault();
          focusSafe(modalButtons[0]);
        }
      }
      return;
    }

    if (wasWinnerModalOpen) {
      if (event.key === 'Escape') {
        event.preventDefault();
        winnerModalDismissed = true;
        render();
      } else if (event.key === 'Tab') {
        const modalButtons = [newGameBtn, dismissWinnerBtn];
        if (event.shiftKey && document.activeElement === modalButtons[0]) {
          event.preventDefault();
          focusSafe(modalButtons[1]);
        } else if (!event.shiftKey && document.activeElement === modalButtons[1]) {
          event.preventDefault();
          focusSafe(modalButtons[0]);
        }
      }
    }
  });
}

// Event listener tombol kalkulator dan bottom sheet di HP
calcToggleBtn.addEventListener('click', function () {
  calcOpen = !calcOpen;
  renderCalc();
  if (calcOpen) {
    focusSafe(calcPanelEl);
  }
});

calcCloseBtn.addEventListener('click', function () {
  calcOpen = false;
  renderCalc();
  focusSafe(calcToggleBtn);
});

calcBackdropEl.addEventListener('click', function () {
  calcOpen = false;
  renderCalc();
  focusSafe(calcToggleBtn);
});

calcPanelEl.addEventListener('click', function (event) {
  const btn = event.target && event.target.closest ? event.target.closest('[data-calc]') : null;
  if (btn) {
    calcInput(btn.getAttribute('data-calc'));
  }
});

fillTeamABtn.addEventListener('click', function () {
  fillScoreFromCalc('a');
});

fillTeamBBtn.addEventListener('click', function () {
  fillScoreFromCalc('b');
});

// Dukungan keyboard fisik saat fokus berada di panel kalkulator
calcPanelEl.addEventListener('keydown', function (event) {
  const key = event.key;
  if ((key >= '0' && key <= '9') || key === '+' || key === '-' || key === '*' || key === '/') {
    event.preventDefault();
    calcInput(key);
  } else if (key === 'Enter' || key === '=') {
    event.preventDefault();
    calcEvaluate();
  } else if (key === 'Backspace') {
    event.preventDefault();
    calcInput('backspace');
  } else if (key === 'Escape') {
    event.preventDefault();
    calcInput('C');
  }
});

// Render awal saat halaman dibuka
render();
