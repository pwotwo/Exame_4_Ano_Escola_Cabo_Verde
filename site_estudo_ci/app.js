const subjects = [
  {
    id: "ci",
    name: "Ciencias Integradas",
    path: "../Ciencias_Integradas_4_Classe_Plano_Cards_Exercicios.md",
    exam: "25 de junho"
  },
  {
    id: "mat",
    name: "Matematica",
    path: "../Matematica_4_Classe_Plano_Cards_Exercicios.md",
    exam: "24 de junho"
  },
  {
    id: "lp",
    name: "Lingua Portuguesa",
    path: "../Lingua_Portuguesa_4_Classe_Plano_Cards_Exercicios.md",
    exam: "23 de junho"
  }
];

const state = {
  subjects: [],
  subjectId: "ci",
  cards: [],
  filteredCards: [],
  topics: [],
  topic: "Todos",
  cardIndex: 0,
  flipped: false,
  hardCards: new Set(JSON.parse(localStorage.getItem("ci-hard-cards") || "[]")),
  quiz: [],
  quizIndex: 0,
  score: 0,
  answered: 0,
  planRows: [],
  exerciseGroups: []
};

const els = {
  tabs: document.querySelectorAll(".tab"),
  views: document.querySelectorAll(".view"),
  subjectList: document.querySelector("#subjectList"),
  subjectTitle: document.querySelector("#subjectTitle"),
  totalCards: document.querySelector("#totalCards"),
  totalQuestions: document.querySelector("#totalQuestions"),
  studyDays: document.querySelector("#studyDays"),
  topicList: document.querySelector("#topicList"),
  cardMeta: document.querySelector("#cardMeta"),
  cardSide: document.querySelector("#cardSide"),
  cardText: document.querySelector("#cardText"),
  flashcard: document.querySelector("#flashcard"),
  prevCard: document.querySelector("#prevCard"),
  nextCard: document.querySelector("#nextCard"),
  flipCard: document.querySelector("#flipCard"),
  markHard: document.querySelector("#markHard"),
  shuffleCards: document.querySelector("#shuffleCards"),
  quizCard: document.querySelector("#quizCard"),
  quizMeta: document.querySelector("#quizMeta"),
  scoreText: document.querySelector("#scoreText"),
  restartQuiz: document.querySelector("#restartQuiz"),
  nextQuestion: document.querySelector("#nextQuestion"),
  planTable: document.querySelector("#planTable"),
  exerciseList: document.querySelector("#exerciseList")
};

function clean(text) {
  return text.replace(/\s+/g, " ").trim();
}

function topicForCard(subjectId, number) {
  if (subjectId === "lp") {
    if (number <= 20) return "Compreensao Leitora";
    if (number <= 64) return "Gramatica";
    if (number <= 100) return "Frase, Pontuacao e Verbos";
    return "Producao Escrita";
  }
  if (subjectId === "mat") {
    if (number <= 55) return "Numeros e Operacoes";
    if (number <= 65) return "Dados e Graficos";
    return "Geometria e Medidas";
  }
  if (number <= 31) return "Relacoes Sociais";
  if (number <= 68) return "Cultura e Cidadania";
  if (number <= 103) return "Atividades Economicas";
  if (number <= 115) return "Celula, Habitat e Cadeia Alimentar";
  if (number <= 136) return "Corpo Humano e Saude";
  if (number <= 146) return "Plantas";
  return "Ambiente e Alteracoes Climaticas";
}

function parseCards(md, subjectId) {
  const regex = /(\d+)\.\s+Frente:\s*([\s\S]*?)\n\s*Verso:\s*([\s\S]*?)(?=\n+\d+\.\s+Frente:|\n+### |\n+## Exercicios|$)/g;
  const cards = [];
  let match;
  while ((match = regex.exec(md)) !== null) {
    const number = Number(match[1]);
    cards.push({
      number,
      front: clean(match[2]),
      back: clean(match[3]),
      topic: topicForCard(subjectId, number),
      subjectId
    });
  }
  return cards;
}

function parsePlan(md) {
  const rows = [];
  const table = md.match(/\| Data \| Estudo principal \| Tarefa \|[\s\S]*?(?=\n## Cards)/);
  if (!table) return rows;
  table[0].split("\n").forEach((line) => {
    if (!line.startsWith("|") || line.includes("---") || line.includes("Data |")) return;
    const cells = line.split("|").slice(1, -1).map(clean);
    if (cells.length === 3) rows.push(cells);
  });
  return rows;
}

function parseExercises(md) {
  const start = md.indexOf("## Exercicios de treino");
  const end = md.indexOf("## Simulado");
  if (start < 0 || end < 0) return [];
  const section = md.slice(start, end);
  const groupRegex = /### (Parte [A-E][\s\S]*?)(?=\n### Parte|\n## Simulado|$)/g;
  const groups = [];
  let match;
  while ((match = groupRegex.exec(section)) !== null) {
    const raw = match[1].trim();
    const [titleLine, ...rest] = raw.split("\n");
    const items = rest
      .join("\n")
      .split(/\n(?=\d+\. )/)
      .map((item) => clean(item.replace(/^\d+\.\s*/, "")))
      .filter(Boolean);
    groups.push({ title: titleLine.trim(), items });
  }
  return groups;
}

function shuffle(list) {
  return [...list].sort(() => Math.random() - 0.5);
}

function buildQuiz(cards) {
  return shuffle(cards).map((card) => {
    const distractors = shuffle(cards.filter((item) => item.number !== card.number))
      .slice(0, 3)
      .map((item) => item.back);
    return {
      question: card.front,
      answer: card.back,
      topic: card.topic,
      options: shuffle([card.back, ...distractors])
    };
  });
}

function setView(viewId) {
  els.tabs.forEach((tab) => tab.classList.toggle("is-active", tab.dataset.view === viewId));
  els.views.forEach((view) => view.classList.toggle("is-active", view.id === viewId));
}

function applyTopic(topic) {
  state.topic = topic;
  state.filteredCards = topic === "Todos" ? [...state.cards] : state.cards.filter((card) => card.topic === topic);
  state.cardIndex = 0;
  state.flipped = false;
  state.quiz = buildQuiz(state.filteredCards);
  state.quizIndex = 0;
  state.score = 0;
  state.answered = 0;
  renderTopics();
  renderCard();
  renderQuiz();
  updateScore();
}

function applySubject(subjectId) {
  const subject = state.subjects.find((item) => item.id === subjectId);
  if (!subject) return;
  state.subjectId = subjectId;
  state.cards = subject.cards;
  state.filteredCards = [...state.cards];
  state.topics = [...new Set(state.cards.map((card) => card.topic))];
  state.topic = "Todos";
  state.cardIndex = 0;
  state.flipped = false;
  state.quiz = buildQuiz(state.cards);
  state.quizIndex = 0;
  state.score = 0;
  state.answered = 0;
  state.planRows = subject.planRows;
  state.exerciseGroups = subject.exerciseGroups;
  els.subjectTitle.textContent = `${subject.name}: bom treino, uma resposta de cada vez.`;
  document.querySelector(".eyebrow").textContent = `Exame: ${subject.exam}`;
  els.totalCards.textContent = state.cards.length;
  els.totalQuestions.textContent = state.cards.length;
  els.studyDays.textContent = state.planRows.length;
  renderSubjects();
  renderTopics();
  renderCard();
  renderQuiz();
  renderPlan();
  renderExercises();
  updateScore();
}

function renderSubjects() {
  els.subjectList.innerHTML = state.subjects.map((subject) => `
    <button class="subject-button ${subject.id === state.subjectId ? "is-active" : ""}" data-subject="${subject.id}">
      ${subject.name}
    </button>
  `).join("");
}

function renderTopics() {
  const allTopics = ["Todos", ...state.topics];
  els.topicList.innerHTML = allTopics.map((topic) => {
    const count = topic === "Todos" ? state.cards.length : state.cards.filter((card) => card.topic === topic).length;
    return `
      <button class="topic-button ${topic === state.topic ? "is-active" : ""}" data-topic="${topic}">
        <strong>${topic}</strong>
        <span>${count} cards</span>
      </button>
    `;
  }).join("");
}

function renderCard() {
  if (!state.filteredCards.length) return;
  const card = state.filteredCards[state.cardIndex];
  els.cardMeta.textContent = `${state.topic} - card ${state.cardIndex + 1} de ${state.filteredCards.length}`;
  els.cardSide.textContent = state.flipped ? "Verso" : "Frente";
  els.cardText.textContent = state.flipped ? card.back : card.front;
  els.markHard.textContent = state.hardCards.has(card.number) ? "Dificil marcado" : "Marcar dificil";
}

function renderQuiz() {
  const quiz = state.quiz[state.quizIndex];
  if (!quiz) {
    els.quizCard.innerHTML = `<p class="question">Quiz terminado.</p><p>Resultado: ${state.score}/${state.answered}</p>`;
    els.quizMeta.textContent = "Recomeca para treinar outra vez.";
    return;
  }
  els.quizMeta.textContent = `${quiz.topic} - pergunta ${state.quizIndex + 1} de ${state.quiz.length}`;
  els.quizCard.innerHTML = `
    <p class="question">${quiz.question}</p>
    <div class="options">
      ${quiz.options.map((option) => `<button class="option" data-option="${encodeURIComponent(option)}">${option}</button>`).join("")}
    </div>
    <div class="feedback" id="feedback"></div>
  `;
}

function answerQuestion(optionButton) {
  if (optionButton.classList.contains("locked")) return;
  const quiz = state.quiz[state.quizIndex];
  const selected = decodeURIComponent(optionButton.dataset.option);
  const options = els.quizCard.querySelectorAll(".option");
  options.forEach((button) => {
    button.classList.add("locked");
    const value = decodeURIComponent(button.dataset.option);
    if (value === quiz.answer) button.classList.add("correct");
  });
  state.answered += 1;
  if (selected === quiz.answer) {
    state.score += 1;
  } else {
    optionButton.classList.add("wrong");
    const feedback = els.quizCard.querySelector("#feedback");
    feedback.textContent = `Resposta certa: ${quiz.answer}`;
    feedback.classList.add("is-visible");
  }
  updateScore();
}

function updateScore() {
  els.scoreText.textContent = `${state.score}/${state.answered}`;
}

function renderPlan() {
  els.planTable.innerHTML = `
    <table>
      <thead><tr><th>Data</th><th>Estudo</th><th>Tarefa</th></tr></thead>
      <tbody>
        ${state.planRows.map(([date, study, task]) => `<tr><td>${date}</td><td>${study}</td><td>${task}</td></tr>`).join("")}
      </tbody>
    </table>
  `;
}

function renderExercises() {
  els.exerciseList.innerHTML = state.exerciseGroups.map((group) => `
    <section class="exercise-group">
      <h3>${group.title}</h3>
      <ol>
        ${group.items.map((item) => `<li>${item}</li>`).join("")}
      </ol>
    </section>
  `).join("");
}

async function init() {
  try {
    const loaded = [];
    for (const subject of subjects) {
      const response = await fetch(subject.path);
      const md = await response.text();
      loaded.push({
        ...subject,
        cards: parseCards(md, subject.id),
        planRows: parsePlan(md),
        exerciseGroups: parseExercises(md)
      });
    }
    state.subjects = loaded;
    applySubject(state.subjectId);
  } catch (error) {
    document.body.innerHTML = `
      <main class="app-shell">
        <section class="panel">
          <h1>Nao consegui carregar o material</h1>
          <p>Abre este site atraves de um servidor local para ele conseguir ler o ficheiro de estudo.</p>
        </section>
      </main>
    `;
  }
}

els.tabs.forEach((tab) => tab.addEventListener("click", () => setView(tab.dataset.view)));

els.topicList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-topic]");
  if (!button) return;
  applyTopic(button.dataset.topic);
  setView("cards");
});

els.subjectList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-subject]");
  if (!button) return;
  applySubject(button.dataset.subject);
  setView("dashboard");
});

els.flashcard.addEventListener("click", () => {
  state.flipped = !state.flipped;
  renderCard();
});

els.flipCard.addEventListener("click", () => {
  state.flipped = !state.flipped;
  renderCard();
});

els.prevCard.addEventListener("click", () => {
  state.cardIndex = (state.cardIndex - 1 + state.filteredCards.length) % state.filteredCards.length;
  state.flipped = false;
  renderCard();
});

els.nextCard.addEventListener("click", () => {
  state.cardIndex = (state.cardIndex + 1) % state.filteredCards.length;
  state.flipped = false;
  renderCard();
});

els.markHard.addEventListener("click", () => {
  const card = state.filteredCards[state.cardIndex];
  if (state.hardCards.has(card.number)) state.hardCards.delete(card.number);
  else state.hardCards.add(card.number);
  localStorage.setItem("ci-hard-cards", JSON.stringify([...state.hardCards]));
  renderCard();
});

els.shuffleCards.addEventListener("click", () => {
  state.filteredCards = shuffle(state.filteredCards);
  state.cardIndex = 0;
  state.flipped = false;
  renderCard();
});

els.quizCard.addEventListener("click", (event) => {
  const button = event.target.closest(".option");
  if (button) answerQuestion(button);
});

els.nextQuestion.addEventListener("click", () => {
  state.quizIndex += 1;
  renderQuiz();
});

els.restartQuiz.addEventListener("click", () => {
  state.quiz = buildQuiz(state.filteredCards);
  state.quizIndex = 0;
  state.score = 0;
  state.answered = 0;
  renderQuiz();
  updateScore();
});

init();
