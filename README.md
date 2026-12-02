# Jesus on Black

Agente que publica uma passagem da Bíblia com reflexão no Instagram **@jesusonblack**, às **06:00** e às **18:00** (Brasília), todos os dias.

- **Post:** carrossel de 2 slides. O 1º traz a passagem e a referência; o 2º, que a pessoa arrasta para o lado, traz uma reflexão curta à luz do evangelho. Fundo liso, Instrument Sans, palavras-chave em negrito, rótulo em cinza embaixo. 1080x1350, JPEG.
- **Feed em xadrez:** a cor vem da posição do post no perfil: 1º preto, 2º branco, 3º preto... Com 3 colunas, isso forma um xadrez perfeito em qualquer momento. A contagem vem do próprio Instagram, então uma falha ou uma nova tentativa não bagunça a ordem.
- **Texto bíblico:** Bíblia King James Fiel 1611 (BKJ1611), BV Books. A editora permite citar livremente o texto bíblico no Brasil ([FAQ](https://bkjfiel.com.br/faq-perguntas-frequentes/)); a legenda dá o crédito no formato que ela sugere, por exemplo `Mateus 11:28-30 (BKJ1611)`.
- **Story:** junto com cada post sai um story 1080x1920 com a passagem, no mesmo visual e na mesma cor, com `@nferdica` escrito embaixo e a marcação de @nferdica feita pela API (menção sem figurinha, que é o que a API do Instagram permite). Liga e desliga em `config.json` (`"stories"`), e a conta marcada fica em `"story_marcar"`. Se o story falhar, as execuções de reserva tentam de novo sem repetir o post do feed.
- **Passagens:** `data/passagens.json`, em ordem. Cada uma tem `texto` e `negrito` (slide 1) e `reflexao` e `reflexao_negrito` (slide 2). Dá para revisar e editar direto aqui no GitHub. Quando restarem 14, a execução mostra um aviso; se acabarem, a lista recomeça do início em vez de deixar de postar.

## Como funciona

O GitHub Actions (`.github/workflows/postar.yml`) roda várias vezes em volta de cada horário. A primeira execução começa uns minutos antes, prepara a imagem e espera o minuto exato. As outras são reserva, caso o agendamento do GitHub atrase ou pule uma execução: antes de postar, o agente olha o último post da conta e não posta de novo se o horário já foi coberto. Uma execução que chegar mais de 3 horas atrasada não posta.

As imagens são salvas em `posts/` e o Instagram a baixa pelo link público do GitHub. Por isso o repositório precisa ser público. Nenhum token fica no código: ele mora só no segredo `IG_TOKEN`.

Se uma execução agendada falhar, o agente abre uma issue "Postagem no Instagram falhou" com o link do erro, e fecha sozinho quando voltar a funcionar.

## Token (uma vez só)

O agente usa um **token de Página**, que não expira enquanto você continuar admin da Página e não trocar a senha do Facebook nem remover o app.

1. Abra o [Depurador de token](https://developers.facebook.com/tools/debug/accesstoken/), cole o token de usuário gerado no Explorador da Graph API e clique em **Estender token de acesso**. Copie o token novo (dura 60 dias).
2. No [Explorador da Graph API](https://developers.facebook.com/tools/explorer/), com o app **Jesus on Black**, cole esse token de 60 dias no campo **Token de acesso** e rode o GET `me/accounts?fields=name,access_token`.
3. Na resposta, copie o `access_token` da Página **Jesus on Black**. Se quiser conferir, cole no Depurador: deve aparecer **Expira: Nunca**.
4. Aqui no GitHub: **Settings > Secrets and variables > Actions > New repository secret**, nome `IG_TOKEN`, valor = o token da Página.

## Botões manuais

Em **Actions > Postar passagem > Run workflow**:

- `checar`: confere o token e a conta, sem postar.
- `previa`: desenha os próximos 6 posts (os 2 slides de cada) com as cores certas e deixa para baixar no fim da execução.
- `agora`: publica a próxima passagem na hora.

## Ligar e desligar

`config.json` tem `"ativo": true/false` para o feed e `"stories": true/false` para os stories. Com `"ativo": false`, os horários não postam nada. Os horários ficam em `horarios`, e o agendamento em UTC no workflow precisa cobrir os mesmos horários.
