# J.A.R.V.I.S — Holographic Neural Command

Sistema multimodal com interface holográfica 3D, Voice Match, Optical Sensor, memória persistente, RAG local, automações, controle de dispositivos e gateway multi-IA.

> O repositório mantém o nome técnico `Ultron_AI` e alguns identificadores internos `ULTRON_*` por compatibilidade com versões anteriores, mas a marca e a interface oficial do sistema são **J.A.R.V.I.S** a partir da v4.31.0.

## J.A.R.V.I.S. Prime Web (beta)

### Prime World: Globo 3D, Mapbox e webcams públicas

O painel Globo oferece duas modalidades: **Globo original** (Globe.gl) e
**Mapbox · Satélite** (Mapbox GL JS v3.30.0, projeção globe e estilo
satellite-streets-v12). O Mapbox funciona apenas com token **público**
`pk.*`, que pode ser configurado no próprio Prime e reutiliza a mesma
chave local `jarvis_mapbox_pk_v1` do Jarvis clássico. Não inclua token
secreto `sk.*`, não publique credenciais em código nem no chat. A conta
Mapbox pode exigir configuração das origens autorizadas no painel da Mapbox.

Mapbox depende de WebGL e de conexão ao provedor. O globo original permanece
disponível se a configuração ou o carregamento do Mapbox falhar.
A seleção Mapbox não implica que todas as camadas ou dados estejam carregados;
falhas de mapa e token devem ser indicadas na interface.

### Prime World: globo 3D e webcams públicas

A experiência Prime agora oferece **Globo** e **Câmeras** na barra superior, com
painel responsivo independente do Neural Ring clássico. Pedidos em texto como
"Jarvis, abra o globo" e "mostre a câmera de Recife" também abrem os painéis.

- Globo 3D usa a biblioteca Globo.gl sob demanda e textura Terra já utilizada
  no projeto clássico. Depende de WebGL e acesso aos recursos públicos externos;
  se indisponíveis, aparece o aviso de falha e uma referência estática.
- Câmeras usam o catálogo existente `jarvis-public-world-cameras-model.js`,
  com pesquisa por cidade/país e links de origem. Reproduções do YouTube
  somente após clique; nenhum sinal ao vivo é confirmado automaticamente.
- **Não** há escuta, ativação de webcam local, acesso a câmera privada,
  monitoramento contínuo nem retransmissão de streams.
- O Canvas e o histórico existente permanecem inalterados.
- Testes automatizados verificam montagem, seleção, catálogo e política de
  reprodução por clique, mas não substituem verificação real no celular.



### Arquitetura dos seis subsistemas (fundação JavaScript)

A especificação conceitual agora possui contratos executáveis em `backend/prime-architecture.js`:
comunicação, inteligência, memória, autonomia, interface/Canvas e segurança/integrações.
O inventário é usado nas instruções do núcleo Prime; há validação determinística
para transições de tarefas e concessões de permissão, com operações desconhecidas
classificadas como críticas. Isso **não ativa** execução de ferramentas nem autenticação.
O executor de futuras integrações deverá aplicar essas verificações **no servidor**,
com autenticação real e registro de evidências antes de qualquer operação.
A interface e a personalidade já utilizam o nome **J.A.R.V.I.S. Prime**; os caminhos
`Ultron_AI` e `ultron-prime-*` permanecem como identificadores de compatibilidade.
A memória D1 existente não constitui por si só uma identidade segura entre dispositivos.
A voz e o aplicativo nativo continuam fora desta entrega.


A versão **J.A.R.V.I.S. Prime** oferece uma interface de conversas inspirada em assistentes
conversacionais modernos, sem substituir o painel holográfico existente.

- **Acesso web:** https://equipezero-web.github.io/Ultron_AI/prime.html
- **Backend:** mesmo Cloudflare Worker canônico em `/api/ai`; inferência por provedores
  configurados, circuito de fallback e roteamento dinâmico de mensagens em linguagem natural.
- **Conversas:** histórico local com criação, busca por título, renomeação, exclusão,
  cópia de respostas, edição via nova mensagem e cancelamento de solicitação.
- **Contexto:** uma chave aleatória do navegador permite continuidade no D1
  entre mensagens da mesma conversa; não é autenticação de conta ou sincronização
  multi-dispositivo. Apagar o histórico do navegador **não** apaga dados do D1.
- **Segurança:** respostas externas são exibidas como texto não confiável, sem injeção de
  HTML. Execução de alterações externas exige ferramentas específicas e permissão;
  o assistente não se autoatribui autoridade para alterar repositórios ou dispositivos.
- **Canvas de trabalho (v1.1):** editor de documentos Markdown, texto, HTML, CSS e
  JavaScript, ao lado do chat no desktop e em tela inteira no celular. Permite abrir
  respostas e blocos de código, editar, criar versões, restaurar, copiar, exportar
  e enviar o conteúdo à IA para revisão. A prévia de código roda somente em iframe
  isolado, com rede, formulários e acesso ao host bloqueados; não é um IDE com
  terminal, compilação remota ou deploy automático.
- **Respostas mais legíveis:** renderização segura de cabeçalhos, listas,
  ênfase, links HTTP(S), citações e blocos de código. Instruções adicionais pedem
  precisão e distinção entre fatos observados e hipóteses, mas não garantem
  respostas sempre corretas.
- **Fora do escopo desta entrega:** APK/app nativo, streaming real de tokens,
  upload de arquivos, voz (em manutenção), agente autônomo com ações ilimitadas,
  conta/sincronização entre dispositivos, homologação integral dos módulos.

## Endereço público

https://equipezero-web.github.io/Ultron_AI/

## Núcleo holográfico v4.31

O Neural Command utiliza Three.js/WebGL como camada de renderização do núcleo central:

- esfera holográfica tridimensional;
- rotação 360° em Yaw/Pitch;
- amortecimento suave por LERP;
- controle por mouse, toque e Optical Sensor;
- anéis concêntricos orbitais;
- partículas neurais e poeira holográfica;
- pulso visual durante fala;
- fragmentação do núcleo ao entrar no Filespace;
- arquivos internos ocultos até a entrada/zoom profundo.

O estado espacial continua sendo fornecido pelo motor Neural 3D existente, preservando os gestos, profundidade, pinça e integração mobile.

## Voice Match / Wake

A frase oficial de ativação é **“Jarvis”**. O runtime mantém compatibilidade interna com a antiga chave de wake para não quebrar o motor de voz estabilizado, mas a experiência apresentada ao operador é J.A.R.V.I.S.

O Voice Match permanece local no dispositivo do navegador.

## Backend canônico

O backend de produção possui um único entrypoint:

`backend/worker.js`

O `backend/wrangler.jsonc` aponta diretamente para `worker.js`.

O contrato esperado de `/api/health` inclui:

- `workerEntrypoint: "worker.js"`
- `singleEntrypoint: true`
- `legacyWorkerChain: false`

Qualquer tentativa do frontend de abrir referências históricas `worker-v2.js` até `worker-v6.js` é redirecionada para `backend/worker.js`.

## Gateway Multi-IA

O backend possui failover entre provedores configurados. As chaves ficam exclusivamente em secrets/variáveis de ambiente; nunca em `index.html`, `config.js` ou no repositório.

Rotas principais:

- `GET /api/health`
- `POST /api/ai`
- `POST /api/voice`
- rotas de memória, pesquisa, visão, Bridge, dispositivos, automações e orquestração.

## Filespace / Ultron_Data

A pasta `Ultron_Data` mantém o nome técnico para compatibilidade com o Local Core e índices existentes. Na interface, ela faz parte do Filespace do J.A.R.V.I.S.

O Filespace permite abrir arquivos, visualizar componentes, mover conteúdo entre arquivos e exportar novas versões sem sobrescrever os originais.

## Segurança operacional

A hierarquia P0→P5 permanece ativa. `STOP`, `PARAR`, `CONGELAR` e `CANCELAR` têm prioridade P0 e interrompem novas etapas operacionais imediatamente.

Ações destrutivas em dispositivos continuam exigindo a política de confirmação apropriada.

## Desenvolvimento local

O frontend usa o backend definido em `config.js`.

Para o backend Node/local, entre em `backend/`, copie `.env.example` para `.env`, configure somente as chaves necessárias e execute:

`npm install`

`npm start`

Nunca publique o arquivo `.env`.

## Globo detalhado no Neural Ring (v4.45)

O J.A.R.V.I.S. mantém uma única visualização central. A esfera Globe.gl/WebGL mostra a Terra no zoom global; ao aproximar e com um token Mapbox público configurado, ela passa a mostrar os tiles oficiais **Mapbox `satellite-streets-v12`** no mesmo elemento do Neural Ring. O mapa detalhado permite aproximar países, estados, cidades, avenidas e ruas (conforme disponibilidade de imagens e dados da região). Ao afastar o zoom novamente, retorna ao globo 3D, sem popup, campo de pesquisa adicional ou página separada.

**Controles do mouse:** passar o cursor sobre o globo não gira nem desloca a Terra. Para girar a esfera, é necessário **clicar com o botão esquerdo, segurar e arrastar**. Ao soltar, a rotação manual cessa. A roda do mouse aproxima/afasta. No modo Mapbox, clicar e arrastar move o mapa, e a roda aproxima até o nível de rua. Os comandos nativos do Jarvis também funcionam, por exemplo: `Jarvis, no globo ache a China`, `Jarvis localize Recife no globo`.

**Token Mapbox sem nova interface:** o token público `pk.` previamente informado não pode ser incluído no GitHub porque o secret scanning bloqueia sua publicação. Em cada navegador, é possível instalá-lo uma vez abrindo `https://equipezero-web.github.io/Ultron_AI/#mapbox_pk=SEU_TOKEN_PUBLICO`. O código salva o token no `localStorage` (`jarvis_mapbox_pk_v1`) e remove o fragmento da barra de endereços imediatamente; o token permanece no navegador. Sem token, o globo 3D continua funcional, mas não pode entregar ruas com os tiles Mapbox. Recomenda-se restringir o token às URLs do site em Mapbox e acompanhar as cotas e os custos.

Apenas um botão **×** para desfazer a seleção de um local aparece após clicar no planeta ou no mapa. No modo Mapbox são mantidos o logotipo e os créditos exigidos pelo fornecedor, sem botões adicionais. Há testes de integração e de navegador para zoom, mouse pressionado, troca de renderizador e volta ao Neural Ring.

## Neural Command Center integrado (v4.46)

A região central do J.A.R.V.I.S. é dedicada exclusivamente à visualização **Neural Ring 3D e Globo 3D/Mapbox**, com troca no mesmo espaço e sem popup. O anel usa geometria toroidal tridimensional desenhada por WebGL real (quatro malhas com profundidade), suspende o render quando o globo está ativo e é restaurado ao sair do globo.

O terminal de respostas/comandos fica lado a lado com quatro módulos operacionais **Optical Sensor, AI Gateway, Computador ↔ Celular e Infra**, reaproveitando os elementos originais com IDs, estados e ações reais, sem duplicar nem simular conexões. A câmera via celular usa a prévia dentro do módulo e não abre mais a janela de câmera quando acionada pelos comandos e botões principais. Respostas de status, agenda, dispositivos e arquivos aparecem somente no terminal existente, sem gerar seções adicionais. A interface é responsiva e, em celulares, organiza o terminal e os módulos abaixo da área 3D sem encobrir o globo.

Os testes verificam WebGL do anel, ativação/retorno ao globo, renderização dos quatro módulos, modo integrado da câmera e largura de tela desktop/mobile. Caso WebGL não esteja disponível, o sistema indica o erro no terminal e apresenta um anel de contingência, sem alegar renderização 3D.

## v4.47 — Globo em camada Mapbox e Neural Ring 3D manipulável

O seletor do Globo agora abre **uma camada de visualização sobre a área central do Neural Command**, sem navegar para outra página. A camada segue a referência HTML enviada pelo operador: mapa Mapbox em projeção `globe`, estilo `satellite-streets-v12`, neblina espacial/iluminação solar, painel informativo no alto à esquerda, painel de coordenadas deslizante à direita somente após clicar numa localização e botão para minimizar/resetar a visão completa. Dois pequenos seletores embaixo permitem voltar ao Neural Ring e reabrir o Globo sem perder os módulos do terminal. A busca geográfica feita por texto/voz do Jarvis continua controlando a câmera do mapa.

O token público Mapbox deve estar previamente gravado neste navegador na chave `jarvis_mapbox_pk_v1` (ou ativado pelo link que acrescenta `#mapbox_pk=...` ao URL). Nunca é colocado no GitHub. Se não houver token ou o Mapbox estiver indisponível, a mesma camada apresenta o globo Globe.gl alternativo e indica a falta de configuração, mantendo os controles de rotação e zoom.

O **Neural Ring original** preserva a paleta holográfica rosa-avermelhada, azul, branco e roxo, mas suas quatro malhas 3D WebGL agora respondem diretamente ao mouse ou toque: **clique/segure e arraste para inclinar e girar**, soltando para encerrar o gesto, com zoom pela roda do mouse. Os anéis internos continuam com suas animações independentes, sem girar sozinhos ao apenas aproximar o cursor. O botão de centralizar restaura ângulos e zoom. É o mesmo Command Center, sem nova aba, com módulos de apoio e terminal existentes abaixo.

## v4.48 — Correções mobile (360–430 px)

Na interface de celular, o **globo Mapbox** suporta pinça de dois dedos para aproximar e afastar (com rotação acidental desabilitada), arraste com um dedo, toque duplo e dois pequenos controles **+ / −** sobre a própria visualização. Esses botões também funcionam no globo Globe.gl alternativo quando não há token Mapbox. No globo alternativo foi implementado rastreamento de dois toques por `pointerId`, calculando o zoom pela distância entre os dedos. O gesto só é capturado sobre o globo, permitindo rolar o restante da página normalmente.

O **painel de digitação** recebe um campo de texto mais baixo com fonte 16px, botão Executar ao lado e atalhos compactos. O terminal de respostas mantém rolagem interna, e os módulos Optical Sensor, AI Gateway, Computador/Celular e Infra passam a formar quatro cartões menores em **duas colunas** inclusive nos celulares estreitos. O Neural Ring 3D mantém seu tamanho e suas animações originais; a reorganização aplica-se ao terminal e aos módulos abaixo dele. Os controles permanecem acessíveis com áreas de toque adequadas.

Testes específicos de navegador móvel verificam zoom com dois dedos, botões de zoom no Globe.gl e no Mapbox, handlers de toque, tipografia do editor, alinhamento em 360px, 390px e 430px e ausência de rolagem horizontal.

## Mobile completo v4.49 — telas estreitas, toque, bateria e teclado

O Neural Ring continua em 3D real e agora responde a pinça de dois dedos (zoom), além de arraste individual. Em celulares, WebGL limita a densidade de pixels do canvas e a taxa de quadros (aproximadamente 30 FPS; 20 FPS em dispositivos de pouca memória), sem recalcular o tamanho do canvas a cada desenho. O Globo.gl também limita a resolução 3D no celular; o Mapbox reduz antialias e elimina fades de tiles em hardware móvel para evitar trabalho gráfico desnecessário. As animações em background são suspensas.

O layout mobile adota as áreas seguras de tela (bordas e recortes), status legível, campo de texto com teclado mostrando **Enviar**, proteção contra envios acidentais durante composição IME, e atalhos em uma faixa horizontal rolável com áreas de toque adequadas. Os painéis Optical Sensor, AI Gateway, computador/celular e Infra preservam status e botões, mas têm textos que quebram naturalmente em cartões compactos. Os controles de zoom do Mapbox permanecem acessíveis. As informações do topo do mapa não interceptam a pinça nem o arraste; a rolagem geral do site permanece habilitada fora do globo. Reduzimos o desfoque pesado em overlays mobile e respeitamos a preferência de movimento reduzido.

A bateria e os tamanhos de buffer variam por dispositivo; os testes usam navegadores simulando celular para verificar pinça no Neural Ring e globo, orientação retrato/paisagem, larguras de 320 a 430 px, teclado, atalhos e limite da densidade de buffer da GPU. Nenhuma chave Mapbox privada ou pública foi adicionada ao código-fonte.

## v4.50 — J.A.R.V.I.S Intelligence: boletim automático Brasil e mundo

O **Ultron gera um boletim de inteligência ao iniciar** e consulta automaticamente a cada 10 minutos **enquanto a aba estiver aberta**. O terminal inclui uma seção integrada com manchetes, fonte, horário de publicação, links, botões **Atualizar**, **Ouvir** e **Voz automática**. Prioridades: Brasil, Santa Catarina, clima/El Niño e mundo. O Ultron também reage ao evento autorizado `ultron:wake-state`: um novo despertar consulta ou reutiliza o último boletim fresco e, caso o usuário tenha autorizado a narração e o sistema de voz esteja habilitado, tenta narrá-lo. Por limitações do navegador, reprodução automática de áudio pode requerer interação manual; a apresentação textual funciona independentemente do áudio.

A rota pública somente leitura `GET /api/briefing` no Cloudflare Worker reutiliza `backend/news-context.js` (Google News + GDELT), consulta o endpoint de avisos do **INMET** e busca o diagnóstico mensal **NOAA/CPC ENSO**. Resultados exibem as datas reais das publicações, somente notícias de até 72 horas em Brasil/mundo ou sete dias nas pautas regionais/climáticas, links oficiais e estado de falha individualizado. Sem fonte confirmada, **não inventa notícias, alertas ou declara ausência de riscos**. O CDN mantém cache de até 10 minutos para reduzir latência e chamadas externas. O boletim do El Niño é mensal, não um alerta emergencial. A página pode abrir a Defesa Civil de Santa Catarina como referência de alertas locais. O painel não realiza ações em dispositivos nem publica mensagens de forma autônoma.

**Limitações:** sem conexão ou indisponibilidade das fontes, é exibida a falha; não é uma central de alerta de emergência nem um monitor 24/7 após fechar o navegador. Para manter notificações quando o site estiver fechado, seria necessário implementar push com inscrição/consentimento e infraestrutura dedicada. O backend requer deploy do Worker Cloudflare, feito pelo workflow de produção se as credenciais do repositório estiverem configuradas. O frontend nunca recebe credenciais de serviços internos.

### Continuidade durante indisponibilidade do Cloudflare

O workflow `.github/workflows/automatic-intelligence-snapshot.yml` consulta as mesmas fontes a cada **15 minutos**, usando o Node do GitHub Actions. Quando existe ao menos uma fonte confirmada, o workflow publica um snapshot JSON em `data/world-briefing.json`. A interface tenta primeiro o Worker e, se falhar, usa o JSON somente se o timestamp estiver dentro de **duas horas**; o painel identifica a origem como **Coleta verificada** e avisa caso o último dado esteja antigo. A versão pública do JSON é acessada pelo `raw.githubusercontent.com`, que reflete commits mesmo quando o GitHub Pages não reconstrói o site. Isso dá maior tolerância a falhas, mas **não garante cobertura em tempo real, nem notificações com a aba fechada**. O deploy Cloudflare faz até três tentativas quando a API retorna um 504 transitório.

## v4.52 — Monitor de inteligência das últimas 24 horas + wheel lock

O coletor do GitHub Actions agenda verificações a cada **15 minutos**, mesmo com o site fechado, obtém manchetes publicadas nas últimas 24 horas de Brasil, Santa Catarina, clima e do mundo, com buscas regionais para América Latina, Europa, Ásia, África, Oriente Médio e Oceania. Em vez de substituir todas as notícias anteriores, o código agora agrega `data/world-intelligence-history.json`, deduplicando URLs e guardando horários de publicação, primeira observação e última observação. A janela é deslizante (24 horas) com limite de 360 eventos e 110 registros de verificação. Essas coletas não são um fluxo de notícias segundo a segundo; o GitHub Actions pode executar com atrasos e tem limites de disponibilidade.

Ao iniciar o Ultron, o painel mostra o histórico recente; ao reconhecer o evento de despertar `ultron:wake-state`, compara `firstSeenAt` com a última ativação gravada no navegador e apresenta as novas manchetes com prioridade para o Brasil, Santa Catarina, eventos urgentes e mundo. Se não houver novos eventos, apresenta destaques do histórico de 24 horas sem dizer que não ocorreu nada. O resumo de voz é ativado por padrão, pode ser desligado no painel e depende da permissão de reprodução de áudio do browser; eventos de voz usam a mesma referência e horário. O marcador de último despertar não é avançado quando o arquivo de histórico está velho. Nenhuma ação de controle de dispositivos é efetuada pelo boletim, e não há notificações do Ultron quando a aba estiver fechada.

**Correção da roda do mouse:** o controlador de rolagem antigo não pode mais forçar a página a se mover enquanto o ponteiro estiver sobre o visual 3D ou o Mapbox. A área Neural Command captura os eventos `wheel` que não foram consumidos pelos renderizadores nativos, evita a rolagem do documento e direciona o zoom à esfera ativa; os detalhes do Mapbox continuam com rolagem interna, e o restante do site mantém a rolagem normal. A cobertura é exercitada em testes com Puppeteer.

## Neural Ring Intelligence v4.53 — notícias com imagens no centro visual

A área central do Neural Ring 3D recebe uma camada independente `modules/neural-intelligence-visual.js`, sobreposta sem abrir nova página nem substituir o renderizador WebGL ou o Globo Mapbox. O painel exibe uma notícia principal (foto apenas se a fonte realmente fornecer URL válida), categoria, manchete, origem, horário de publicação, botão de detalhes **no mesmo painel**, link para a reportagem e até três chamadas secundárias com miniaturas. Quando nenhuma foto verificável estiver disponível ou a imagem falhar, usa um espaço visual neutro identificado como "FONTE SEM IMAGEM" — não cria imagens falsas do acontecimento.

A fila de notícias prioriza Brasil, Santa Catarina, clima e mundo, preserva fatos das últimas 24 horas e evita duplicatas por URL. Ao receber o evento `ultron:wake-state`, o módulo de inteligência envia também os destaques do último despertar para o Ring, destaca visualmente o cartão e respeita a narração já configurada. A mudança de notícia ocorre aproximadamente a cada 12,5 segundos enquanto o painel estiver visível, sem hover, foco ou detalhes abertos; existem setas manuais, controles para expandir/recolher e botão para abrir a fonte externa sob solicitação. Alertas severos do INMET são mostrados somente quando retornam da fonte com indicação de validade. O diagnóstico mensal ENSO não é rotulado como alerta emergencial.

O coletor preserva fotos reais publicadas por GDELT (`socialimage`), RSS com `media:content`/`media:thumbnail`/`enclosure` ou imagem incluída na descrição da fonte. URLs são validadas e propagadas ao arquivo `data/world-intelligence-history.json`; uma atualização posterior sem foto não apaga uma foto já validada. O Ring continua girando, respondendo a toque/zoom. O Globo e o Mapbox recebem uma versão compacta da mesma camada de notícias, sem cobrir toda a navegação. No mobile, cartões pequenos com imagem e faixa horizontal de secundárias mantêm o comando e a visualização 3D utilizáveis. O teste `tests/neural-intelligence-visual-smoke.mjs` verifica fonte, foto, alertas, despertar, carrossel, detalhes internos, Globo e responsividade.
