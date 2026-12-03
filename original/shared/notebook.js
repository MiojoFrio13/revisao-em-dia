const notebookSubjects = {
  biologia: { label: "Biologia", short: "Bio", tone: "green" },
  fisica: { label: "Física", short: "Fís", tone: "amber" },
  quimica: { label: "Química", short: "Quím", tone: "lilac" },
  matematica: { label: "Matemática", short: "Mat", tone: "blue" },
  portugues: { label: "Português", short: "Port", tone: "amber" },
  historia: { label: "História", short: "Hist", tone: "coral" },
  geografia: { label: "Geografia", short: "Geo", tone: "teal" },
  humanidades: { label: "Humanidades", short: "Hum", tone: "pink" },
  literatura: { label: "Literatura", short: "Lit", tone: "amber" }
};
const notebookExams = {
  enem: { label: "ENEM", tone: "amber" },
  fuvest: { label: "FUVEST", tone: "blue" },
  unicamp: { label: "UNICAMP", tone: "teal" },
  vunesp: { label: "VUNESP", tone: "lilac" }
};
const notebookCategories = {
  conceitual: { label: "Conceitual", tone: "blue" },
  conta: { label: "Conta (cálculo)", tone: "coral" },
  leitura: { label: "Leitura", tone: "amber" },
  lacuna: { label: "Lacuna", tone: "lilac" },
  cronico: { label: "Crônico", tone: "coral" },
  distracao: { label: "Distração", tone: "teal" },
  interpretacao: { label: "Interpretação", tone: "neutral" }
};
const notebookLimits = { topic: 160, description: 3000, occurrences: 9999 };
const notebookTags = {
  frequente: { label: "Frequente", tone: "amber" },
  extremo: { label: "Extremo", tone: "coral" },
  rapido: { label: "Rápido", tone: "blue" },
  "cai-sempre": { label: "Cai sempre", tone: "teal" }
};
