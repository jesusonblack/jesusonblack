# Jesus on Black

Agente que publica um versículo por post no Instagram **@jesusonblack**, às **06:00** e às **18:00** (Brasília), todos os dias.

- **Visual:** fundo liso, versículo em Instrument Sans com as palavras-chave em negrito e a referência em cinza embaixo. 1080x1350, JPEG.
- **Feed organizado:** a cor vem da posição do post no perfil, em blocos de 3: posts 1 a 3 pretos, 4 a 6 brancos, 7 a 9 pretos, e assim por diante. A contagem vem do próprio Instagram, então uma falha ou uma nova tentativa não bagunça a ordem.
- **Versículos:** `data/versiculos.json`, Almeida Revista e Corrigida (ARC), em ordem e sem repetir. 478 versículos, o suficiente para cerca de 8 meses com 2 posts por dia. O agente avisa quando acabar.
- **Legenda:** o texto do versículo e a referência.

## Como funciona

O GitHub Actions (`.github/workflows/postar.yml`) roda várias vezes em volta de cada horário. A primeira execução começa uns minutos antes, prepara a imagem e espera o minuto exato. As outras são reserva, caso o agendamento do GitHub atrase ou pule uma execução: antes de postar, o agente olha o último post da conta e não posta de novo se o horário já foi coberto. Uma execução que chegar mais de 3 horas atrasada não posta.

A imagem é salva em `posts/` e o Instagram a baixa pelo link público do GitHub. Por isso o repositório precisa ser público. Nenhum token fica no código: ele mora só no segredo `IG_TOKEN`.

Se uma execução agendada falhar, o agente abre uma issue "Postagem no Instagram falhou" com o link do erro, e fecha sozinho quando voltar a funcionar.

## Token (uma vez só)

O agente usa um **token de Página**, que não expira enquanto você continuar admin da Página e não trocar a senha do Facebook nem remover o app.

1. Abra o [Depurador de token](https://developers.facebook.com/tools/debug/accesstoken/), cole o token de usuário gerado no Explorador da Graph API e clique em **Estender token de acesso**. Copie o token novo (dura 60 dias).
2. No [Explorador da Graph API](https://developers.facebook.com/tools/explorer/), com o app **Jesus on Black**, cole esse token de 60 dias no campo **Token de acesso** e rode o GET `me/accounts?fields=name,access_token`.
3. Na resposta, copie o `access_token` da Página **Jesus on Black**. Se quiser conferir, cole no Depurador: deve aparecer **Expira: Nunca**.
4. Aqui no GitHub: **Settings > Secrets and variables > Actions > New repository secret**, nome `IG_TOKEN`, valor = o token da Página.

## Botões manuais

Em **Actions > Postar versículo > Run workflow**:

- `checar`: confere o token e a conta, sem postar.
- `previa`: desenha os próximos 6 posts com as cores certas e deixa para baixar no fim da execução.
- `agora`: publica o próximo versículo na hora.

## Ligar e desligar

`config.json` tem `"ativo": true/false`. Com `false`, os horários não postam nada. Os horários ficam em `horarios`, e o agendamento em UTC no workflow precisa cobrir os mesmos horários.
