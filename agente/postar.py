"""Publica a próxima passagem no Instagram (@jesusonblack), em carrossel de 2 slides:
slide 1 com a passagem (BKJ 1611) e slide 2 com a reflexão.

Uso:
  python agente/postar.py agendado   # chamado pelo agendamento: só posta no horário
  python agente/postar.py agora      # posta já, fora do horário (botão manual)
  python agente/postar.py previa     # só desenha os próximos 6 posts (2 slides cada) em previa/
  python agente/postar.py checar     # confere token e conta, sem postar

Regras que deixam o feed organizado e evitam post duplicado:
- A cor sai da posição global do post (quantos posts a conta já tem), em xadrez:
  posts ímpares pretos, pares brancos. Como o perfil tem 3 colunas, isso forma um xadrez
  perfeito em qualquer momento. A contagem vem do próprio Instagram, então falha não bagunça.
- Antes de postar, olha o último post da conta: se já existe um post deste horário, não posta de novo.
- A passagem vem de data/passagens.json na ordem; estado/estado.json guarda a próxima.
  Se a lista acabar, recomeça do início (melhor repetir do que deixar de postar) e avisa.
"""
import json
import os
import subprocess
import sys
import time
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import requests

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(AQUI)
sys.path.insert(0, AQUI)
import render  # noqa: E402

CONFIG = json.load(open(os.path.join(RAIZ, "config.json"), encoding="utf-8"))
PASSAGENS = json.load(open(os.path.join(RAIZ, "data", "passagens.json"), encoding="utf-8"))
AVISO_ESTOQUE = 14  # avisa quando restarem estas passagens (7 dias)
ESTADO_ARQ = os.path.join(RAIZ, "estado", "estado.json")
GRAPH = f"https://graph.facebook.com/{CONFIG['versao_graph']}"
FUSO = ZoneInfo(CONFIG["fuso"])
ANTECEDENCIA_MAX = timedelta(minutes=20)  # roda um pouco antes e espera o horário exato


class ErroGraph(Exception):
    pass


def log(*a):
    print(datetime.now(FUSO).strftime("%Y-%m-%d %H:%M:%S"), *a, flush=True)


# ---------------------------------------------------------------- Graph API
def graph(metodo, caminho, tentativas=4, **params):
    token = os.environ.get("IG_TOKEN", "").strip()
    if not token:
        raise ErroGraph("Segredo IG_TOKEN não configurado no repositório.")
    cab = {"Authorization": f"Bearer {token}"}
    for n in range(1, tentativas + 1):
        try:
            if metodo == "GET":
                r = requests.get(f"{GRAPH}/{caminho}", params=params, headers=cab, timeout=60)
            else:
                r = requests.post(f"{GRAPH}/{caminho}", data=params, headers=cab, timeout=60)
            dados = r.json()
        except (requests.RequestException, ValueError) as e:
            erro, transitorio = {"message": type(e).__name__}, True
        else:
            if "error" not in dados and r.ok:
                return dados
            erro = dados.get("error", {"message": f"HTTP {r.status_code}"})
            transitorio = r.status_code >= 500 or erro.get("is_transient") or erro.get("code") in (1, 2, 4, 17, 32, 613)
        msg = f"{metodo} {caminho.split('?')[0]}: {erro.get('message')} (código {erro.get('code')}, sub {erro.get('error_subcode')})"
        if erro.get("code") == 190:
            raise ErroGraph(msg + " -> o token expirou ou foi revogado. Gere um novo token de Página e atualize o segredo IG_TOKEN.")
        if not transitorio or n == tentativas:
            raise ErroGraph(msg)
        log(f"Erro temporário, tentando de novo ({n}/{tentativas}): {msg}")
        time.sleep(15 * n)


def conta_instagram():
    ig = os.environ.get("IG_USER_ID", "").strip()
    if not ig:
        pag = graph("GET", "me", fields="id,name,instagram_business_account")
        ig = (pag.get("instagram_business_account") or {}).get("id")
        if not ig:
            raise ErroGraph("O token não é da Página Jesus on Black ou a Página não tem Instagram ligado. Use o token de Página.")
    info = graph("GET", ig, fields="username,media_count")
    return ig, info


def ultimo_post(ig):
    d = graph("GET", f"{ig}/media", fields="id,caption,timestamp", limit=1).get("data", [])
    if not d:
        return None
    p = d[0]
    p["quando"] = datetime.strptime(p["timestamp"], "%Y-%m-%dT%H:%M:%S%z")
    return p


# ---------------------------------------------------------------- horário
def horario_alvo(agora):
    """Devolve o horário (06:00/18:00) que esta execução deve cobrir, ou None."""
    slots = []
    for dia in (agora.date() - timedelta(days=1), agora.date(), agora.date() + timedelta(days=1)):
        for h in CONFIG["horarios"]:
            hh, mm = map(int, h.split(":"))
            slots.append(datetime(dia.year, dia.month, dia.day, hh, mm, tzinfo=FUSO))
    futuros = [s for s in slots if agora < s <= agora + ANTECEDENCIA_MAX]
    if futuros:
        return futuros[0]
    passados = [s for s in slots if s <= agora and agora - s <= timedelta(minutes=CONFIG["atraso_maximo_min"])]
    return passados[-1] if passados else None


# ---------------------------------------------------------------- git
def git(*args):
    return subprocess.run(["git", *args], cwd=RAIZ, check=True, capture_output=True, text=True).stdout.strip()


def commit_e_push(arquivos, mensagem):
    git("add", *arquivos)
    if not git("diff", "--cached", "--name-only"):  # nada novo para enviar (ex.: imagem idêntica já no repo)
        return git("rev-parse", "HEAD")
    git("commit", "-m", mensagem)
    for n in range(5):
        try:
            git("push", "origin", "HEAD")
            return git("rev-parse", "HEAD")
        except subprocess.CalledProcessError:
            time.sleep(5 * (n + 1))
            git("pull", "--rebase", "origin", git("rev-parse", "--abbrev-ref", "HEAD"))
    raise RuntimeError("Não consegui enviar o commit para o GitHub.")


def ler_estado():
    return json.load(open(ESTADO_ARQ, encoding="utf-8"))


def salvar_estado(est):
    with open(ESTADO_ARQ, "w", encoding="utf-8") as f:
        json.dump(est, f, ensure_ascii=False, indent=2)
        f.write("\n")


# ---------------------------------------------------------------- regras do feed
def tema_da_posicao(n):
    """n = quantos posts a conta já tem. Xadrez: 1º preto, 2º branco, 3º preto..."""
    return "preto" if n % 2 == 0 else "branco"


def legenda(v):
    return f"{v['ref']} (BKJ1611)"


# ---------------------------------------------------------------- publicar
def esperar_url(url):
    for _ in range(24):
        try:
            if requests.head(url, timeout=20).status_code == 200:
                return
        except requests.RequestException:
            pass
        time.sleep(5)
    raise RuntimeError("A imagem não ficou disponível no link público a tempo.")


def esperar_container(cont):
    for _ in range(36):
        st = graph("GET", cont, fields="status_code").get("status_code")
        if st == "FINISHED":
            return
        if st in ("ERROR", "EXPIRED"):
            raise ErroGraph(f"O Instagram recusou a imagem (status {st}).")
        time.sleep(5)
    raise ErroGraph("O Instagram demorou demais para processar as imagens.")


def publicar(ig, urls, texto):
    """Carrossel: um container por slide, depois o container do carrossel, depois publica."""
    filhos = []
    for u in urls:
        c = graph("POST", f"{ig}/media", image_url=u, is_carousel_item="true")["id"]
        esperar_container(c)
        filhos.append(c)
    cont = graph("POST", f"{ig}/media", media_type="CAROUSEL", children=",".join(filhos), caption=texto)["id"]
    esperar_container(cont)
    return graph("POST", f"{ig}/media_publish", tentativas=1, creation_id=cont)["id"]


def publicar_story(ig, url, marcar):
    """Story 9:16. A marcação vai por user_tags (menção sem figurinha, o que a API permite)."""
    params = {"image_url": url, "media_type": "STORIES"}
    if marcar:
        params["user_tags"] = json.dumps([{"username": marcar}])
    try:
        cont = graph("POST", f"{ig}/media", **params)["id"]
    except ErroGraph as e:
        if not marcar:
            raise
        log(f"::warning::O Instagram não aceitou a marcação de @{marcar} ({e}); publicando o story sem ela (o @ continua escrito na imagem).")
        params.pop("user_tags")
        cont = graph("POST", f"{ig}/media", **params)["id"]
    esperar_container(cont)
    return graph("POST", f"{ig}/media_publish", tentativas=1, creation_id=cont)["id"]


def story_ja_publicado(ig, alvo):
    try:
        d = graph("GET", f"{ig}/stories", fields="id,timestamp").get("data", [])
    except ErroGraph as e:
        log(f"Não consegui ler os stories ativos ({e}).")
        return None
    for st in d:
        quando = datetime.strptime(st["timestamp"], "%Y-%m-%dT%H:%M:%S%z")
        if quando >= alvo - timedelta(minutes=15):
            return st["id"]
    return None


def garantir_story(ig, alvo):
    """Publica o story do post deste horário, se os stories estiverem ligados e ainda faltar."""
    if not CONFIG.get("stories"):
        return
    est = ler_estado()
    h = est["historico"][-1] if est["historico"] else None
    if not h or h["horario"] != alvo.strftime("%Y-%m-%d %H:%M") or h.get("story_id"):
        return
    sid = story_ja_publicado(ig, alvo)
    if not sid:
        v = next(x for x in PASSAGENS if x["ref"] == h["ref"])
        nome = f"posts/{alvo:%Y-%m-%d_%H%M}_{h['n']:03d}_story.jpg"
        render.story(v, h["tema"], os.path.join(RAIZ, nome), CONFIG.get("story_marcar"))
        sha = commit_e_push([nome], f"Imagem do story {h['n']}: {v['ref']}")
        url = f"https://raw.githubusercontent.com/{os.environ['GITHUB_REPOSITORY']}/{sha}/{nome}"
        esperar_url(url)
        log(f"Publicando o story de {v['ref']}.")
        sid = publicar_story(ig, url, CONFIG.get("story_marcar"))
    log(f"Story publicado (id {sid}).")
    h["story_id"] = sid
    salvar_estado(est)
    commit_e_push(["estado/estado.json"], f"Story do post {h['n']}: {h['ref']}")


def postar(forcar=False):
    if not CONFIG["ativo"] and not forcar:
        log("Postagem desativada em config.json (ativo: false). Nada a fazer.")
        return
    agora = datetime.now(FUSO)
    alvo = agora if forcar else horario_alvo(agora)
    if alvo is None:
        log("Fora da janela de horário. Nada a fazer.")
        return
    ig, info = conta_instagram()
    log(f"Conta @{info.get('username')} com {info.get('media_count')} posts. Horário alvo: {alvo:%d/%m %H:%M}.")

    ult = ultimo_post(ig)
    if not forcar and ult and ult["quando"] >= alvo - timedelta(minutes=15):
        log(f"Já existe post deste horário ({ult['quando'].astimezone(FUSO):%d/%m %H:%M}).")
        garantir_story(ig, alvo)
        return

    est = ler_estado()
    k = est["proximo"] % len(PASSAGENS)
    # se o último post já é a passagem k (o estado não chegou a ser salvo), avança
    if ult and legenda(PASSAGENS[k]) in (ult.get("caption") or ""):
        log(f"{PASSAGENS[k]['ref']} já foi publicada; avançando a lista.")
        k = (k + 1) % len(PASSAGENS)
    if est["proximo"] >= len(PASSAGENS) and k == est["proximo"] % len(PASSAGENS):
        log("::warning::A lista de passagens acabou e recomeçou do início. Adicione passagens novas em data/passagens.json.")
    v = PASSAGENS[k]
    n = int(info.get("media_count", 0))
    tema = tema_da_posicao(n)

    os.makedirs(os.path.join(RAIZ, "posts"), exist_ok=True)
    base = f"posts/{alvo:%Y-%m-%d_%H%M}_{k + 1:03d}"
    nomes = [base + "_1.jpg", base + "_2.jpg"]
    render.slide_passagem(v, tema, os.path.join(RAIZ, nomes[0]))
    render.slide_reflexao(v, tema, os.path.join(RAIZ, nomes[1]))
    sha = commit_e_push(nomes, f"Imagens do post {k + 1}: {v['ref']} ({tema})")
    urls = [f"https://raw.githubusercontent.com/{os.environ['GITHUB_REPOSITORY']}/{sha}/{nm}" for nm in nomes]
    for u in urls:
        esperar_url(u)

    if alvo > datetime.now(FUSO):
        espera = (alvo - datetime.now(FUSO)).total_seconds()
        log(f"Esperando {int(espera)} s até {alvo:%H:%M}.")
        time.sleep(espera)
        ult = ultimo_post(ig)
        if not forcar and ult and ult["quando"] >= alvo - timedelta(minutes=15):
            log("Outro processo já postou este horário.")
            return

    log(f"Publicando post #{n + 1} da conta: {v['ref']} em fundo {tema}.")
    try:
        media_id = publicar(ig, urls, legenda(v))
    except ErroGraph:
        # a publicação pode ter saído mesmo com erro na resposta; confere antes de falhar
        time.sleep(20)
        ult = ultimo_post(ig)
        if ult and legenda(v) in (ult.get("caption") or "") and ult["quando"] >= alvo - timedelta(minutes=15):
            media_id = ult["id"]
        else:
            raise
    log(f"Publicado (id {media_id}).")

    est["proximo"] = k + 1
    est["historico"].append({"n": k + 1, "ref": v["ref"], "tema": tema, "posicao_no_feed": n + 1,
                             "horario": alvo.strftime("%Y-%m-%d %H:%M"), "media_id": media_id})
    salvar_estado(est)
    commit_e_push(["estado/estado.json"], f"Postado {k + 1}: {v['ref']}")
    garantir_story(ig, alvo)
    restam = len(PASSAGENS) - (k + 1)
    if restam <= AVISO_ESTOQUE:
        log(f"::warning::Restam {restam} passagens novas em data/passagens.json. Depois disso a lista recomeça.")


def previa():
    """Desenha os próximos 6 posts, com as cores que vão sair, em previa/."""
    pasta = os.path.join(RAIZ, "previa")
    os.makedirs(pasta, exist_ok=True)
    k = ler_estado()["proximo"]
    n = None
    if os.environ.get("IG_TOKEN"):
        try:
            n = int(conta_instagram()[1].get("media_count", 0))
        except ErroGraph as e:
            log(f"Não consegui ler a conta ({e}); usando a posição 0.")
    n = n or 0
    for i in range(6):
        v = PASSAGENS[(k + i) % len(PASSAGENS)]
        tema = tema_da_posicao(n + i)
        base = os.path.join(pasta, f"{i + 1}_{tema}_{v['ref'].replace(' ', '_').replace(':', '-')}")
        render.slide_passagem(v, tema, base + "_1.jpg")
        render.slide_reflexao(v, tema, base + "_2.jpg")
    log(f"Prévia salva em previa/ a partir da passagem {k % len(PASSAGENS) + 1}, posição {n + 1} do feed.")


def checar():
    ig, info = conta_instagram()
    ult = ultimo_post(ig)
    log(f"Token OK. Conta @{info.get('username')} ({ig}), {info.get('media_count')} posts.")
    if ult:
        log(f"Último post: {ult['quando'].astimezone(FUSO):%d/%m/%Y %H:%M}.")
    est = ler_estado()
    log(f"Próxima passagem: {est['proximo'] % len(PASSAGENS) + 1} de {len(PASSAGENS)}; restam {max(0, len(PASSAGENS) - est['proximo'])} novas.")


if __name__ == "__main__":
    modo = sys.argv[1] if len(sys.argv) > 1 else "agendado"
    try:
        {"agendado": lambda: postar(False), "agora": lambda: postar(True), "previa": previa, "checar": checar}[modo]()
    except (ErroGraph, RuntimeError) as e:
        log(f"ERRO: {e}")
        sys.exit(1)
