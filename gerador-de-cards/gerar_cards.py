"""Gera cards de pergunta e resposta para o Revisão em Dia usando IA local (Ollama).

Uso (no PowerShell, dentro desta pasta):
    python gerar_cards.py "C:\\caminho\\aula.pdf" --disciplina "Cálculo I" --assunto "Limites"

Ou arraste o arquivo (PDF, TXT ou MD) em cima de "Gerar cards.bat".

O resultado é um arquivo "<nome>.cards.json" ao lado do original. No app: Cards > Importar JSON.
Os cards entram como "a revisar": você confere e aprova no app antes de entrarem na agenda.
"""
import argparse
import json
import re
import sys
import unicodedata
import urllib.error
import urllib.request
from pathlib import Path

OLLAMA = "http://localhost:11434"
MODELO_PADRAO = "qwen3:8b"
LIMITES = {"materia": 80, "assunto": 160, "subtopico": 160, "pergunta": 1000,
           "resposta": 4000, "trecho_origem": 4000, "fonte": 500}

ESQUEMA = {
    "type": "object",
    "properties": {"cards": {"type": "array", "items": {
        "type": "object",
        "properties": {
            "subtopico": {"type": "string"},
            "pergunta": {"type": "string"},
            "resposta": {"type": "string"},
            "trecho_origem": {"type": "string"},
        },
        "required": ["subtopico", "pergunta", "resposta", "trecho_origem"],
    }}},
    "required": ["cards"],
}

INSTRUCOES = """Você cria flashcards de revisão espaçada para um estudante universitário brasileiro.
Regras:
- Escreva em português do Brasil.
- Use SOMENTE o conteúdo do trecho. Não invente fatos, números ou fórmulas.
- Uma ideia por card. Pergunta curta e específica; resposta direta (1 a 3 frases).
- Prefira perguntas que exigem lembrar ou aplicar (por quê, como, qual a diferença, o que acontece se), não só definições.
- Evite perguntas de sim/não e perguntas que dependam de "segundo o texto".
- Em "trecho_origem", copie a frase do texto que justifica a resposta.
- Em "subtopico", dê um rótulo curto (2 a 5 palavras).
- Se o trecho não tiver conteúdo útil (sumário, referências, exercícios sem teoria), devolva uma lista vazia."""


def ler_texto(caminho: Path) -> list[tuple[str, str]]:
    """Devolve [(rótulo da origem, texto)], uma entrada por página no PDF."""
    if caminho.suffix.lower() == ".pdf":
        try:
            from pypdf import PdfReader
        except ImportError:
            sys.exit("Para ler PDF, instale o pypdf uma vez:  python -m pip install pypdf")
        leitor = PdfReader(str(caminho))
        return [(f"p. {i}", pagina.extract_text() or "") for i, pagina in enumerate(leitor.pages, 1)]
    return [("", caminho.read_text(encoding="utf-8", errors="replace"))]


def em_blocos(paginas, tamanho=3500):
    """Junta páginas/parágrafos em blocos de ~tamanho caracteres, guardando de onde vieram."""
    blocos, atual, origens = [], "", []
    for origem, texto in paginas:
        texto = re.sub(r"[ \t]+", " ", texto)
        for paragrafo in re.split(r"\n\s*\n", texto):
            paragrafo = paragrafo.strip()
            if not paragrafo:
                continue
            if atual and len(atual) + len(paragrafo) > tamanho:
                blocos.append((atual, origens))
                atual, origens = "", []
            atual += paragrafo + "\n\n"
            if origem and origem not in origens:
                origens.append(origem)
    if atual.strip():
        blocos.append((atual, origens))
    return blocos


def chamar_ollama(modelo, texto, diretrizes, quantidade):
    pedido = f"{INSTRUCOES}\n{diretrizes}\nCrie até {quantidade} cards a partir deste trecho:\n\n{texto}"
    corpo = json.dumps({
        "model": modelo,
        "messages": [{"role": "user", "content": pedido}],
        "format": ESQUEMA,
        "stream": False,
        "think": False,
        "options": {"temperature": 0.3, "num_ctx": 8192},
    }).encode("utf-8")
    req = urllib.request.Request(f"{OLLAMA}/api/chat", data=corpo, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=600) as resp:
        conteudo = json.loads(resp.read())["message"]["content"]
    return json.loads(conteudo).get("cards", [])


def chave(pergunta: str) -> str:
    texto = unicodedata.normalize("NFKD", pergunta)
    texto = "".join(c for c in texto if not unicodedata.combining(c)).lower()
    return re.sub(r"[?!.]+$", "", re.sub(r"\s+", " ", texto)).strip()


def limpar(card, base):
    final = {**base, **{k: str(card.get(k, "")).strip() for k in ("subtopico", "pergunta", "resposta", "trecho_origem")}}
    return {k: v[:LIMITES[k]] for k, v in final.items()}


def verificar_ollama(modelo):
    try:
        with urllib.request.urlopen(f"{OLLAMA}/api/tags", timeout=5) as resp:
            nomes = [m["name"] for m in json.loads(resp.read()).get("models", [])]
    except (urllib.error.URLError, OSError):
        sys.exit("O Ollama não está rodando. Abra o aplicativo Ollama (ou rode 'ollama serve') e tente de novo.")
    if not any(n == modelo or n.split(":")[0] == modelo for n in nomes):
        sys.exit(f"O modelo '{modelo}' não está baixado. Rode:  ollama pull {modelo}")


def main():
    p = argparse.ArgumentParser(description="Gera cards para o Revisão em Dia com IA local (Ollama).")
    p.add_argument("arquivo", type=Path, help="PDF, TXT ou MD")
    p.add_argument("--disciplina", help="ex.: Cálculo I (se faltar, pergunta)")
    p.add_argument("--assunto", help="ex.: Limites (se faltar, usa o nome do arquivo)")
    p.add_argument("--modelo", default=MODELO_PADRAO)
    p.add_argument("--por-bloco", type=int, default=5, help="máximo de cards por bloco de ~1 página")
    p.add_argument("--diretrizes", type=Path, help="arquivo .md com regras extras para esta disciplina")
    p.add_argument("--saida", type=Path)
    a = p.parse_args()

    if not a.arquivo.exists():
        sys.exit(f"Arquivo não encontrado: {a.arquivo}")
    disciplina = (a.disciplina or input("Disciplina (ex.: Cálculo I): ").strip() or "Geral")[:80]
    assunto = (a.assunto or a.arquivo.stem.replace("_", " "))[:160]
    diretrizes = ""
    padrao = Path(__file__).with_name("diretrizes") / f"{disciplina}.md"
    for arq in (a.diretrizes, padrao):
        if arq and arq.exists():
            diretrizes = "Regras extras desta disciplina:\n" + arq.read_text(encoding="utf-8")
            break

    verificar_ollama(a.modelo)
    blocos = em_blocos(ler_texto(a.arquivo))
    if not blocos:
        sys.exit("Não encontrei texto no arquivo. Se for PDF escaneado (imagem), ele precisa de OCR antes.")

    cards, vistos = [], set()
    for n, (texto, origens) in enumerate(blocos, 1):
        print(f"Bloco {n}/{len(blocos)} ({', '.join(origens) or 'texto'})...", flush=True)
        try:
            gerados = chamar_ollama(a.modelo, texto, diretrizes, a.por_bloco)
        except Exception as e:  # um bloco ruim não derruba o resto
            print(f"  pulei este bloco: {e}")
            continue
        fonte = f"{a.arquivo.name} {', '.join(origens)}".strip()
        for card in gerados:
            card = limpar(card, {"materia": disciplina, "assunto": assunto, "fonte": fonte})
            k = chave(card["pergunta"])
            if card["pergunta"] and card["resposta"] and k not in vistos:
                vistos.add(k)
                cards.append(card)
        print(f"  {len(cards)} cards até agora")

    saida = a.saida or a.arquivo.with_suffix(".cards.json")
    saida.write_text(json.dumps({"cards": cards}, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\nPronto: {len(cards)} cards em {saida}\nNo app: Cards > Importar JSON.")


if __name__ == "__main__":
    main()
