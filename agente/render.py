"""Desenha os slides do post (1080x1350, JPEG): fundo liso, texto em Instrument Sans,
palavras-chave em negrito e um rótulo em caixa alta cinza embaixo.
Slide 1 = a passagem (rótulo: a referência). Slide 2 = a reflexão (rótulo: REFLEXÃO)."""
import os
from PIL import Image, ImageDraw, ImageFont

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONTE = os.path.join(RAIZ, "fonts", "InstrumentSans.ttf")
W, H = 1080, 1350
MARGEM = 96
LARGURA_MAX = 830          # deixa as linhas com borda irregular, como no modelo aprovado
ALTURA_MAX = int(H * 0.62)  # espaço máximo do bloco de texto

TEMAS = {
    "preto":  {"fundo": (0, 0, 0),       "texto": (255, 255, 255), "ref": (140, 140, 140)},
    "branco": {"fundo": (255, 255, 255), "texto": (0, 0, 0),       "ref": (128, 128, 128)},
}


def fonte(tamanho, peso):
    f = ImageFont.truetype(FONTE, tamanho)
    vals = []
    for a in f.get_variation_axes():
        n = a["name"].decode() if isinstance(a["name"], bytes) else a["name"]
        vals.append(peso if n.lower().startswith("weight") else 100)
    f.set_variation_by_axes(vals)
    return f


def palavras(texto, negritos):
    """Divide em palavras e marca negrito nas que caem dentro das frases destacadas."""
    marcado = [False] * len(texto)
    for frase in negritos:
        i = texto.find(frase)
        if i >= 0:
            for k in range(i, i + len(frase)):
                marcado[k] = True
    out, pos = [], 0
    for w in texto.split(" "):
        j = texto.index(w, pos)
        letras = [marcado[k] for k in range(j, j + len(w)) if texto[k].isalnum()]
        out.append((w, bool(letras) and all(letras)))
        pos = j + len(w)
    return out


def quebrar(toks, reg, bld, largura):
    linhas, atual, w_atual = [], [], 0
    esp = reg.getlength(" ")
    for w, b in toks:
        ww = (bld if b else reg).getlength(w)
        add = ww if not atual else esp + ww
        if atual and w_atual + add > largura:
            linhas.append(atual)
            atual, w_atual = [(w, b)], ww
        else:
            atual.append((w, b))
            w_atual += add
    if atual:
        linhas.append(atual)
    # evita uma palavra sozinha na última linha
    if len(linhas) > 1 and len(linhas[-1]) == 1 and len(linhas[-2]) > 2:
        linhas[-1].insert(0, linhas[-2].pop())
    return linhas


TAM_MAX, TAM_MIN = 92, 52


def medir(texto, negritos):
    """Escolhe o maior tamanho de letra em que o texto cabe. Devolve (tam, linhas, altura, cabe)."""
    toks = palavras(texto, negritos)
    tam = TAM_MAX
    while True:
        reg, bld = fonte(tam, 400), fonte(tam, 650)
        linhas = quebrar(toks, reg, bld, LARGURA_MAX)
        altura = int(tam * 1.08) * (len(linhas) - 1) + reg.getmetrics()[0]
        if altura <= ALTURA_MAX:
            return tam, linhas, altura, True
        if tam <= TAM_MIN:
            return tam, linhas, altura, False
        tam -= 2


def cabe(texto, negritos=()):
    return medir(texto, list(negritos))[3]


def espacado(d, x, y, texto, f, cor, espaco=5):
    for c in texto:
        d.text((x, y), c, font=f, fill=cor, anchor="ls")
        x += f.getlength(c) + espaco


def desenhar(texto, ref, negritos, tema, saida, altura_tela=H, rodape=None):
    """altura_tela=1350 para o feed (4:5) ou 1920 para o story (9:16).
    rodape: texto pequeno em cinza perto da base (no story, a marcação @nferdica)."""
    cores = TEMAS[tema]
    tam, linhas, altura, _ = medir(texto, negritos)
    reg, bld = fonte(tam, 400), fonte(tam, 650)
    entre = int(tam * 1.08)
    f_ref = fonte(34, 500)
    vao = int(tam * 1.45)
    bloco = altura + vao + 32
    topo = (altura_tela - bloco) / 2 - altura_tela * 0.03
    im = Image.new("RGB", (W, altura_tela), cores["fundo"])
    d = ImageDraw.Draw(im)
    y = topo + reg.getmetrics()[0]
    esp = reg.getlength(" ")
    for ln in linhas:
        x = MARGEM
        for w, b in ln:
            f = bld if b else reg
            d.text((x, y), w, font=f, fill=cores["texto"], anchor="ls")
            x += f.getlength(w) + esp
        y += entre
    y = y - entre + vao
    espacado(d, MARGEM, y, ref.upper(), f_ref, cores["ref"])
    if rodape:
        # acima da barra de resposta do story (zona segura de ~250 px embaixo)
        espacado(d, MARGEM, altura_tela - 300, rodape, f_ref, cores["ref"], espaco=2)
    im.save(saida, "JPEG", quality=95, subsampling=0, optimize=True)
    return saida


def slide_passagem(p, tema, saida):
    return desenhar(p["texto"], p["ref"], p.get("negrito", []), tema, saida)


def slide_reflexao(p, tema, saida):
    return desenhar(p["reflexao"], "Reflexão", p.get("reflexao_negrito", []), tema, saida)


def story(p, tema, saida, marcar=None):
    """Versão 9:16 (1080x1920) com a passagem; marcar = @usuário escrito embaixo."""
    return desenhar(p["texto"], p["ref"], p.get("negrito", []), tema, saida,
                    altura_tela=1920, rodape=f"@{marcar}" if marcar else None)
