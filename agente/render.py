"""Desenha o post (1080x1350, JPEG): fundo liso, versículo em Instrument Sans,
palavras-chave em negrito e a referência em caixa alta cinza embaixo."""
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


def desenhar(texto, ref, negritos, tema, saida):
    cores = TEMAS[tema]
    toks = palavras(texto, negritos)
    tam = 92
    while True:
        reg, bld = fonte(tam, 400), fonte(tam, 650)
        linhas = quebrar(toks, reg, bld, LARGURA_MAX)
        entre = int(tam * 1.08)
        altura = entre * (len(linhas) - 1) + reg.getmetrics()[0]
        if altura <= ALTURA_MAX or tam <= 52:
            break
        tam -= 2
    f_ref = fonte(34, 500)
    vao = int(tam * 1.45)
    bloco = altura + vao + 32
    topo = (H - bloco) / 2 - H * 0.03
    im = Image.new("RGB", (W, H), cores["fundo"])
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
    x = MARGEM
    for c in ref.upper():
        d.text((x, y), c, font=f_ref, fill=cores["ref"], anchor="ls")
        x += f_ref.getlength(c) + 5
    im.save(saida, "JPEG", quality=95, subsampling=0, optimize=True)
    return saida


def post(versiculo, tema, saida):
    return desenhar(versiculo["texto"], versiculo["ref"], versiculo.get("negrito", []), tema, saida)
