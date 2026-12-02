/*
  ARQUIVO: app.js
  O QUE É: a conversa inteira. O assistente:
    0. Mostra o termo de uso no chat e espera o aceite ("Li e aceito").
    1. Pergunta qual benefício a pessoa quer verificar.
    2. Faz as perguntas do benefício uma por uma, no chat.
    3. Pede o endereço (rua e número) e acha o CRAS e a Defensoria mais perto.
       Se não achar, pede o bairro ou a regional.
    4. Mostra a possibilidade, os documentos e as unidades.
    5. Depois disso, responde dúvidas livres (pelo servidor assistente.py).

  IMPORTANTE: os valores do bloco REGRAS mudam com o tempo. Confira antes de publicar.
*/

/* =========================================================================
   REGRAS: valores usados nas contas. Edite AQUI quando mudarem.
   ========================================================================= */
const REGRAS = {
  SALARIO_MINIMO: 1621,                       // CONFERIR o valor vigente
  BPC_LIMITE_PER_CAPITA: 1621 / 4,            // BPC: renda por pessoa abaixo de 1/4 do salário mínimo
  BPC_IDADE_IDOSO: 65,                        // idade do BPC para pessoa idosa
  BOLSA_LIMITE_PER_CAPITA: 218,               // CONFERIR o valor vigente
  APOSENT_IDADE_URBANA: { homem: 65, mulher: 62 },
  APOSENT_IDADE_RURAL: { homem: 60, mulher: 55 },
  APOSENT_ANOS_CARENCIA: 15                   // 180 contribuições mensais
};

/* Benefícios que aparecem no início da conversa. */
const DIREITOS = [
  { label: "BPC", valor: "bpc" },
  { label: "Aposentadoria por idade", valor: "aposentadoria" },
  { label: "Bolsa Família", valor: "bolsa" }
];

/* Regionais de Belo Horizonte. Os nomes precisam ser iguais aos de unidades.js. */
const REGIONAIS = ["Barreiro", "Centro-Sul", "Leste", "Nordeste", "Noroeste", "Norte", "Oeste", "Pampulha", "Venda Nova"];

/* Última pergunta de todo benefício: onde a pessoa mora, para indicar a unidade mais perto. */
const ETAPA_REGIONAL = {
  id: "regional",
  tipo: "endereco",
  texto: "Por último, qual é o endereço da sua casa em Belo Horizonte? Digite a rua, o número e o bairro. Assim eu indico o CRAS e a Defensoria mais perto. (Ex.: Rua Dona Benta, 145)",
  opcoes: [...REGIONAIS, "Não sei"]
};

/* =========================================================================
   TERMO DE USO: aparece no chat antes de qualquer pergunta.
   ========================================================================= */
const TEXTO_TERMO = `
  <p>Olá! Eu sou o assistente do <strong>Tenho Direito?</strong>. Hoje vou fazer uma triagem para te ajudar a identificar se você tem direito a algum benefício.</p>`;

/* =========================================================================
   ROTEIROS: perguntas de cada benefício, na ordem da conversa.
     id    -> nome interno da resposta
     tipo  -> "numero" (digitar), "sim_nao" (botões) ou "opcoes" (botões com opções)
     texto -> o que o assistente pergunta
     se    -> (opcional) decide se a pergunta aparece, com base nas respostas anteriores
   As perguntas seguem o roteiro de triagem em PDF, em versão resumida.
   ========================================================================= */
const ROTEIROS = {
  /* BPC: só perguntas que mudam a orientação ou o próximo passo.
     Nome, documentos, despesas e informações sem efeito no resultado foram retirados. */
  bpc: [
    { id: "idade", tipo: "numero",
      texto: "Qual é a idade da pessoa que vai pedir o BPC?" },
    { id: "outroIdoso", tipo: "sim_nao",
      texto: "A pessoa recebe aposentadoria, pensão ou outro benefício?",
      se: (r) => r.idade >= REGRAS.BPC_IDADE_IDOSO },
    { id: "deficiencia", tipo: "sim_nao",
      texto: "A pessoa tem alguma doença, deficiência ou limitação?",
      se: (r) => r.idade < REGRAS.BPC_IDADE_IDOSO },
    { id: "impedimento", tipo: "sim_nao",
      texto: "Essa condição dificulta a participação dela na sociedade, em igualdade com outras pessoas?",
      se: (r) => r.idade < REGRAS.BPC_IDADE_IDOSO && r.deficiencia === true },
    { id: "duracao", tipo: "sim_nao",
      texto: "Os efeitos dessa condição já duram ou devem durar pelo menos dois anos?",
      se: (r) => r.idade < REGRAS.BPC_IDADE_IDOSO && r.deficiencia === true },
    { id: "barreiras", tipo: "sim_nao",
      texto: "Ela precisa de ajuda para tomar banho, se alimentar, andar, estudar, trabalhar ou sair de casa?",
      se: (r) => r.idade < REGRAS.BPC_IDADE_IDOSO && r.deficiencia === true },
    { id: "grupo", tipo: "numero",
      texto: "Quantas pessoas fazem parte do grupo familiar, incluindo quem pede? Contam cônjuge, pais, irmãos solteiros, filhos solteiros e menores tutelados que moram na mesma casa." },
    { id: "renda", tipo: "numero",
      texto: "Qual é a renda mensal somada do grupo familiar, em reais? Digite 0 se não houver renda." },
    { id: "rendaInformal", tipo: "sim_nao",
      texto: "Existe renda informal ou trabalho ocasional na família?" },
    { id: "outroBeneficio", tipo: "sim_nao",
      texto: "Algum outro integrante da família recebe BPC ou benefício de até um salário mínimo?" },
    { id: "cadUnico", tipo: "sim_nao",
      texto: "A família está inscrita no Cadastro Único?" },
    { id: "jaPediu", tipo: "sim_nao",
      texto: "A pessoa já pediu o BPC ao INSS?" },
    { id: "resultadoPedido", tipo: "opcoes",
      texto: "Qual foi o resultado do pedido?",
      opcoes: ["Foi negado", "Está aguardando análise", "Foi aprovado"],
      se: (r) => r.jaPediu === true }
  ],

  /* Aposentadoria por idade: mesma lógica. */
  aposentadoria: [
    { id: "idade", tipo: "numero",
      texto: "Quantos anos a pessoa tem hoje?" },
    { id: "mulher", tipo: "sim_nao",
      texto: "A pessoa é mulher?" },
    { id: "trabalho", tipo: "opcoes",
      texto: "Onde a pessoa trabalhou principalmente?",
      opcoes: ["Principalmente na cidade", "Principalmente no campo", "Na cidade e no campo"] },
    { id: "contribuiu", tipo: "sim_nao",
      texto: "Já contribuiu para o INSS, com carteira assinada, como autônoma, contribuinte individual ou empregada doméstica?" },
    { id: "anteriorReforma", tipo: "sim_nao",
      texto: "Começou a contribuir antes da Reforma da Previdência de 2019 (novembro de 2019)?",
      se: (r) => r.contribuiu === true },
    { id: "anos", tipo: "numero",
      texto: "Quantos anos de contribuição ao INSS a pessoa acredita ter?",
      se: (r) => r.contribuiu === true },
    { id: "pendencia", tipo: "sim_nao",
      texto: "Há períodos sem registro no CNIS, contribuições em atraso ou vínculos que o INSS ainda não reconheceu?",
      se: (r) => r.contribuiu === true },
    { id: "docsRurais", tipo: "sim_nao",
      texto: "Tem documentos da época do trabalho rural, como notas de produtor, contratos ou cadastro rural?",
      se: (r) => r.trabalho === "Principalmente no campo" || r.trabalho === "Na cidade e no campo" },
    { id: "ruralAntigo", tipo: "sim_nao",
      texto: "O trabalho rural foi antes de 1991?",
      se: (r) => r.trabalho === "Na cidade e no campo" },
    { id: "jaPediu", tipo: "sim_nao",
      texto: "A pessoa já pediu a aposentadoria ao INSS?" },
    { id: "resultadoPedido", tipo: "opcoes",
      texto: "Qual foi o resultado do pedido?",
      opcoes: ["Foi negado", "Está aguardando análise", "Foi aprovado"],
      se: (r) => r.jaPediu === true }
  ],

  bolsa: [
    { id: "pessoas", tipo: "numero",
      texto: "Quantas pessoas moram na sua casa, incluindo você?" },
    { id: "renda", tipo: "numero",
      texto: "Qual é a renda total mensal da família, em reais? Digite 0 se não houver renda." },
    { id: "filhos", tipo: "sim_nao",
      texto: "Há crianças, adolescentes ou gestantes na família?" }
  ],

  cras: [
    { id: "pessoas", tipo: "numero",
      texto: "Quantas pessoas moram na sua casa, incluindo você?" },
    { id: "vulnerabilidade", tipo: "sim_nao",
      texto: "Você tem dificuldade para pagar contas básicas, como comida, aluguel ou remédios?" }
  ]
};

/* Nome do benefício, usado nos textos. */
const NOMES = {
  bpc: "BPC",
  aposentadoria: "Aposentadoria por idade",
  bolsa: "Bolsa Família",
  cras: "Atendimento no CRAS"
};

/* Documentos que costumam ser pedidos. Pode variar: confirmar no local. */
const DOCUMENTOS = {
  bpc: [
    "Documento com foto e CPF da pessoa que pede",
    "CPF e documento de todas as pessoas do grupo familiar",
    "Cadastro Único atualizado",
    "Laudos, exames ou relatórios médicos atualizados (no caso de deficiência)",
    "Comprovante de residência",
    "Comprovantes de renda da família"
  ],
  aposentadoria: [
    "Documento com foto e CPF",
    "Extrato do CNIS atualizado (pelo Meu INSS)",
    "Carteira de trabalho, carnês ou comprovantes de pagamento ao INSS",
    "Contratos, holerites ou termos de rescisão, se houver",
    "Documentos da época do trabalho rural, se houver",
    "Carta de indeferimento ou protocolo, se já tiver pedido"
  ],
  bolsa: [
    "Documento com foto (RG ou CNH)",
    "CPF de todas as pessoas da família",
    "Cadastro Único atualizado (se não tiver, o CRAS faz o cadastro)",
    "Comprovante de residência"
  ],
  cras: [
    "Documento com foto e CPF",
    "Comprovante de residência",
    "Cadastro Único, se já tiver"
  ]
};

/* =========================================================================
   ESTADO DA CONVERSA
   ========================================================================= */
let direito = null;        // benefício escolhido
let respostas = {};        // o que a pessoa respondeu
let passo = 0;             // posição na lista de perguntas ativas
let modo = "inicio";       // inicio | pergunta | fim | duvida
let historicoChat = [];    // mensagens para o assistente de dúvidas
let proximas = null;       // unidades mais perto do endereço (ou do bairro)
let etapaBairro = false;   // true quando o endereço não foi achado e pedimos o bairro
let aceitou = false;       // true depois que a pessoa aceita o termo no chat
let nomeUsuario = "";     // primeiro nome ou apelido, se a pessoa informar

const $ = (id) => document.getElementById(id);
const campo = $("campo-chat");
const btnEnviar = $("btn-enviar");
const digitandoHtml = '<span class="digitando"><span></span><span></span><span></span></span>';

/* =========================================================================
   PERGUNTAS: lista de perguntas que valem agora
   ========================================================================= */
function perguntasAtivas() {
  const perguntas = ROTEIROS[direito].filter((p) => !p.se || p.se(respostas));
  return modo === "localizacao" ? [ETAPA_REGIONAL] : perguntas;
}

/* =========================================================================
   MENSAGENS: o que aparece no chat
   ========================================================================= */
let leituraResultado = false;
function rolar() {
  if (leituraResultado) return;
  const area = $("mensagens");
  area.scrollTop = area.scrollHeight;
  requestAnimationFrame(() => { if (!leituraResultado) area.scrollTop = area.scrollHeight; });
}

/* Cria um balão vazio do tipo "bot" ou "usuario". */
function criarBalao(tipo) {
  const balao = document.createElement("div");
  balao.className = `balao balao--${tipo}`;
  $("mensagens").appendChild(balao);
  rolar();
  return balao;
}

/* O assistente "digita" por um instante e depois mostra o texto. */
function bot(html, depoisDeMostrar) {
  const balao = criarBalao("bot");
  balao.innerHTML = digitandoHtml;
  setTimeout(() => {
    balao.innerHTML = html;
    rolar();
    if (depoisDeMostrar) depoisDeMostrar();
  }, 450);
}

/* Mensagem da pessoa. textContent evita que o texto vire código. */
function usuario(texto) {
  leituraResultado = false;
  const balao = criarBalao("usuario");
  balao.textContent = texto;
}

/* Escapa texto digitado pela pessoa antes de mostrá-lo como HTML. */
function escapar(texto) {
  return String(texto).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

/* Mostra as opções clicáveis. Ao clicar, as opções somem e a escolha vai para aoEscolher. */
function definirAcoes(lista, aoEscolher = responder) {
  const area = $("acoes");
  area.innerHTML = "";
  lista.forEach((op) => {
    const botao = document.createElement("button");
    botao.type = "button";
    botao.className = "opcao-chat";
    botao.textContent = op.label;
    botao.addEventListener("click", () => {
      definirAcoes([]);
      aoEscolher(op.valor, op.label);
    });
    area.appendChild(botao);
  });
  rolar();
}

/* Liga ou desliga a digitação enquanto o servidor responde. */
function bloquearEntrada(ocupado) {
  campo.disabled = ocupado;
  btnEnviar.disabled = ocupado;
}

/* =========================================================================
   TERMO: o aceite acontece dentro do chat.
   Só depois de "Li e aceito" a conversa começa e a página mostra só o chat.
   ========================================================================= */
function pedirAceite(temaInicial) {
  bloquearEntrada(true);
  bot(TEXTO_TERMO, () => {
    definirAcoes([{ label: "Li e aceito", valor: "aceito" }], () => {
      aceitou = true;
      usuario("Li e aceito");
      
      bloquearEntrada(false);
      document.querySelectorAll("[data-tema]").forEach((cartao) => { cartao.disabled = false; });

      const tema = temaInicial && DIREITOS.find((d) => d.valor === temaInicial);
      if (tema) {
        escolherDireito(tema.valor, tema.label);
        return;
      }
      perguntarNome();
    });
  });
}

/* =========================================================================
   FLUXO: conversa passo a passo
   ========================================================================= */
/* Depois do aceite: pergunta o nome (opcional) e só então o benefício. */
function perguntarNome() {
  modo = "nome";
  bot("Qual é o seu nome? Pode ser só o primeiro nome, ou clique em Pular.", () => {
    campo.type = "text";
    campo.placeholder = "Digite seu nome";
    definirAcoes([{ label: "Pular", valor: "pular" }], (valor, label) => {
      usuario(label);
      escolherBeneficio();
    });
    campo.focus({ preventScroll: true });
  });
}

function escolherBeneficio() {
  modo = "inicio";
  campo.placeholder = "Digite sua resposta...";
  const saudacao = nomeUsuario ? `Prazer, ${escapar(nomeUsuario)}! ` : "";
  bot(`${saudacao}Qual benefício você quer verificar?`, () => {
    definirAcoes(DIREITOS, escolherDireito);
  });
}

function iniciarConversa(temaInicial) {
  leituraResultado = false;
  $("mensagens").innerHTML = "";
  definirAcoes([]);
  direito = null;
  respostas = {};
  passo = 0;
  modo = "inicio";
  historicoChat = [];
  campo.type = "text";
  campo.value = "";
  campo.placeholder = "Digite sua resposta...";
  proximas = null;
  etapaBairro = false;

  // Sem aceite, o termo vem primeiro.
  if (!aceitou) {
    pedirAceite(temaInicial);
    return;
  }

  if (temaInicial) {
    const tema = DIREITOS.find((d) => d.valor === temaInicial);
    if (tema) escolherDireito(tema.valor, tema.label);
    return;
  }

  bot("Olá! Sou o assistente do Tenho Direito?. Qual benefício você quer verificar?", () => {
    definirAcoes(DIREITOS, escolherDireito);
  });
}

function escolherDireito(valor, label) {
  usuario(label);
  direito = valor;
  respostas = {};
  passo = 0;
  bot("Vou fazer algumas perguntas simples. Você pode clicar nas opções ou digitar a resposta.", continuar);
}

/* Faz a próxima pergunta ou, se acabaram, mostra o resultado. */
function continuar() {
  const ativas = perguntasAtivas();
  if (passo < ativas.length) {
    modo = "pergunta";
    const pergunta = ativas[passo];
    definirAcoes([]);
    bot((pergunta.id === "paraQuem" && respostas.nome ? "Prazer, " + escapar(respostas.nome) + "! " : "") + pergunta.texto, () => mostrarEntrada(pergunta));
  } else {
    finalizar();
  }
}

/* Prepara o jeito de responder: digitar número, endereço ou clicar em opções. */
function mostrarEntrada(pergunta) {
  campo.value = "";
  if (pergunta.tipo === "endereco") {
    campo.type = "text";
    campo.inputMode = "text";
    campo.removeAttribute("pattern");
    campo.placeholder = etapaBairro ? "Digite o seu bairro" : "Digite a rua e o número";
    definirAcoes([{ label: "Não sei, escolher a regional", valor: "lista" }, {label:"Prefiro não informar meu endereço",valor:"Pular"}], (valor, label) => {
      if (valor === "Pular") { responder(valor,label); return; }
      usuario(label);
      bot("Escolha a sua regional:", () => {
        definirAcoes(ETAPA_REGIONAL.opcoes.map((o) => ({ label: o, valor: o })), responder);
      });
    });
    campo.focus({ preventScroll: true });
    return;
  }
  if (pergunta.tipo === "texto") {
    campo.type = "text"; campo.placeholder = "Digite sua resposta"; definirAcoes([{label:"Pular",valor:""}]); return;
  }
  if (pergunta.tipo === "numero") {
    definirAcoes(["meses", "anoInicio"].includes(pergunta.id) ? [{ label: "Não sei", valor: 0 }] : []);
    campo.step = "any";
    campo.type = "number";
    campo.inputMode = "numeric";
    campo.placeholder = "Digite um número e envie";
    campo.focus({ preventScroll: true });
  } else {
    campo.type = "text";
    campo.placeholder = "Escolha uma das opções acima";
    const opcoes = pergunta.tipo === "sim_nao"
      ? [{ label: "Sim", valor: true }, { label: "Não", valor: false }]
      : pergunta.opcoes.map((o) => ({ label: o, valor: o }));
    definirAcoes(opcoes, responder);
  }
}

/* Guarda a resposta vinda de um botão ou de um número digitado. */
function responder(valor, label) {
  usuario(label);
  registrar(valor);
}

/* Guarda a resposta da pergunta atual e segue para a próxima. */
function registrar(valor) {
  if (modo === "localizacao") { respostas.regional = valor; finalizarLocalizacao(); return; }
  const pergunta = perguntasAtivas()[passo];
  respostas[pergunta.id] = valor;
  passo++;
  etapaBairro = false;
  continuar();
}

/* Resultado: card com o nível, documentos, encaminhamento e espaço para dúvidas. */
function finalizar() {
  leituraResultado = true;
  const areaResultado = $("mensagens");
  const inicioResultado = areaResultado.scrollHeight;
  modo = "fim";
  definirAcoes([]);
  bloquearEntrada(true);
  bot(montarResultado(CALCULOS[direito]()), () => {
    areaResultado.scrollTop = inicioResultado;
    bot(montarDocumentos(direito), () => {
      bot(textoProximoPasso(), () => {
        definirAcoes([{ label: "Colocar meu endereço", valor: "sim" }, { label: "Agora não", valor: "nao" }], (valor, label) => {
          leituraResultado = false;
          usuario(label);
          if (valor === "nao") {
            bot("Tudo bem. Se quiser, é só informar o endereço depois. Quer tirar alguma dúvida?", () => {
              modo = "duvida";
              bloquearEntrada(false);
              campo.placeholder = "Escreva sua dúvida...";
              definirAcoes([{ label: "Fazer outra verificação", valor: "recomecar" }], () => iniciarConversa());
            });
            return;
          }
          modo = "localizacao";
          bloquearEntrada(false);
          mostrarEntrada(ETAPA_REGIONAL);
        });
      });
    });
  });
}

function finalizarLocalizacao() {
  modo = "fim";
  definirAcoes([]);
  bloquearEntrada(true);
  const abrirDuvidas = () => bot("Ficou alguma dúvida sobre o benefício, os documentos ou os próximos passos? Pode perguntar!", () => {
    modo = "duvida";
    bloquearEntrada(false);
    campo.placeholder = "Escreva sua dúvida...";
    definirAcoes([{label:"Fazer outra verificação",valor:"recomecar"}], () => iniciarConversa());
  });
  if (respostas.regional === "Pular") abrirDuvidas();
  else bot(montarEncaminhamento(respostas.regional, proximas), abrirDuvidas);
}
/* Card do resultado: uma frase grande, sem passos extensos.
   Se a pessoa já pediu e foi negada, aparece o bloco de explicação. */
function montarResultado(res) {
  const cores = { positivo: "#184E3A", analise: "#795300", nao: "#1E3446" };
  const fundos = { positivo: "#E9F2EE", analise: "#FDF6E7", nao: "#E8EFF6" };
  const cor = cores[res.nivel] || cores.analise;
  const fundo = fundos[res.nivel] || fundos.analise;
  const manchete = res.nivel === "positivo" ? "Você pode ter direito!"
    : res.nivel === "analise" ? "Você pode ter direito. Vamos conferir."
      : "Não identificamos agora.";
  const [principal, ...restante] = res.msgs;
  const negativa = res.negativa ? `
    <div style="background:white;border:1px solid ${cor};border-radius:10px;padding:12px;margin:12px 0">
      <strong>Seu pedido não foi aprovado?</strong>
      <p class="res-texto">Isso acontece com frequência. A carta de indeferimento do INSS informa o motivo. A Defensoria Pública pode analisar a carta e orientar sobre recurso, sem custo.</p>
    </div>` : "";
  return `<div class="res-card" style="border-top:5px solid ${cor};padding:18px;background:${fundo};color:#1E3446">
    <p style="font-size:1.9rem;font-weight:800;line-height:1.2;color:${cor};margin:0 0 8px">${escapar(manchete)}</p>
    <p style="font-size:1.25rem;font-weight:700;margin:0 0 10px">${escapar(res.titulo)}</p>
    <p class="res-texto" style="font-size:1.1rem">${escapar(principal || "")}</p>
    ${restante.map((m) => `<p class="res-texto">${escapar(m)}</p>`).join("")}
    ${negativa}
    <p class="nota">Esta é uma orientação, não uma decisão. Quem decide sobre o benefício é o INSS.</p>
  </div>`;
}

/* Lista de documentos em formato de checklist. */
function montarDocumentos(d) {
  return `<div class="res-card">
    <h4 class="res-titulo-menor">Documentos para levar (${NOMES[d]})</h4>
    <ul class="res-checks">${DOCUMENTOS[d].map((x) => `<li>${x}</li>`).join("")}</ul>
    <p class="nota">A lista pode variar. Confirme no local antes de ir.</p>
  </div>`;
}

/* Encaminhamento: aposentadoria e pedido negado vão para a Defensoria mais perto.
   Os demais benefícios vão para o CRAS mais perto. A lista completa fica recolhida. */
function montarEncaminhamento(regional, prox) {
  const aposentadoria = direito === "aposentadoria";
  const negado = respostas.resultadoPedido === "Foi negado";
  const cras = prox && prox.cras ? UNIDADES_CRAS.find((x) => x.nome === prox.cras.nome) : null;
  const defensoria = prox && prox.defensoria ? UNIDADES_DEFENSORIA.find((x) => x.nome === prox.defensoria.nome) : null;

  const lista = [];
  if (defensoria && (aposentadoria || negado)) lista.push({ unidade: defensoria, km: prox.defensoria.km });
  if (cras && !aposentadoria) lista.push({ unidade: cras, km: prox.cras.km });

  let html = '<div class="res-card"><h4 class="res-titulo-menor">Para onde ir</h4>';
  if (lista.length > 0) {
    const onde = prox.origem === "endereco"
      ? "o endereço informado"
      : `o bairro <strong>${escapar(prox.descricao)}</strong>`;
    const titulo = aposentadoria || negado ? "Defensoria Pública mais perto" : "CRAS mais perto";
    html += `<p class="res-texto"><strong>${titulo}</strong> de ${onde}:</p>`;
    html += lista.map((x) => cartaoUnidade(x.unidade, x.km)).join("");
    html += '<p class="nota">A distância é em linha reta. Use "Ver como chegar" para conferir a rota.</p>';
  } else if (aposentadoria) {
    html += '<p class="res-texto">Veja a Defensoria Pública mais perto de você na lista abaixo:</p>';
    html += UNIDADES_DEFENSORIA.map((u) => cartaoUnidade(u)).join("");
  } else if (regional && regional !== "Não sei") {
    html += `<p class="res-texto">Ainda não tenho a unidade mais próxima deste local. Estes são os CRAS da regional <strong>${escapar(regional)}</strong>:</p>`;
    html += UNIDADES_CRAS.filter((u) => u.regional === regional).map((u) => cartaoUnidade(u)).join("");
  } else {
    html += '<p class="res-texto">Procure o CRAS mais perto de você. Veja a lista completa:</p>';
    html += `<details><summary>Ver todos os CRAS de Belo Horizonte</summary>${UNIDADES_CRAS.map((u) => cartaoUnidade(u)).join("")}</details>`;
  }

  return html + "</div>";
}

/* Texto que convida a pessoa a informar o endereço, conforme o benefício. */
function textoProximoPasso() {
  if (direito === "aposentadoria") {
    return "Para dar andamento de graça, a Defensoria Pública orienta você sobre o pedido. Informe seu endereço e eu mostro a Defensoria mais perto.";
  }
  if (respostas.resultadoPedido === "Foi negado") {
    return "Como o pedido foi negado, a Defensoria pode analisar a carta e orientar sobre o recurso, de graça. Informe seu endereço e eu mostro a Defensoria mais perto.";
  }
  return "Para dar andamento de graça, o CRAS faz o seu cadastro e te encaminha. Informe seu endereço e eu mostro o CRAS mais perto.";
}

/* Cartão de uma unidade, com telefone, distância (se houver) e rota. */
function cartaoUnidade(unidade, km = null) {
  // O link de ligação usa só o primeiro telefone quando há dois.
  const primeiro = (unidade.telefone || "").split("/")[0].replace(/[^0-9+]/g, "");
  const telefone = primeiro.length >= 8
    ? `<a href="tel:${primeiro}">${unidade.telefone}</a>`
    : (unidade.telefone || "não informado");
  const rota = "https://www.google.com/maps/dir/?api=1&destination=" +
    encodeURIComponent(`${unidade.endereco}, Belo Horizonte, MG`);
  const distancia = km !== null && km !== undefined
    ? `<div class="unidade__linha">Cerca de ${String(km).replace(".", ",")} km em linha reta</div>`
    : "";

  return `<div class="unidade">
    <strong class="unidade__nome">${unidade.nome}</strong>
    <div class="unidade__linha">${unidade.endereco}</div>
    ${distancia}
    <div class="unidade__linha">Telefone: ${telefone}</div>
    <div class="unidade__linha">Horário: ${unidade.horario}</div>
    <a href="${rota}" target="_blank" rel="noopener">📍 Ver como chegar</a>
  </div>`;
}

/* Busca a regional pelo nome do bairro, sem acento e sem diferença de maiúsculas. */
function normalizarTexto(texto) {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim().replace(/\s+/g, " ");
}

function buscarBairro(texto) {
  return BAIRROS_REGIONAL[normalizarTexto(texto)] || null;
}

/* Endereço digitado: o servidor acha a coordenada e devolve o CRAS e a Defensoria mais perto. */
async function tratarEndereco(texto) {
  usuario(texto);
  bloquearEntrada(true);
  const balao = criarBalao("bot");
  balao.innerHTML = digitandoHtml;

  let dados = null;
  let erro = { erro: "Não consegui localizar o endereço agora. Informe o bairro ou escolha a regional." };
  try {
    const resposta = await fetch("/api/unidade-proxima", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endereco: texto })
    });
    const corpo = await resposta.json();
    if (resposta.ok) dados = corpo;
    else erro = corpo;
  } catch (e) {
    // Sem conexão com o servidor: cai no caminho do bairro.
  }
  bloquearEntrada(false);

  if (!dados) {
    balao.textContent = erro.erro;
    etapaBairro = true;
    campo.placeholder = "Digite o seu bairro";
    bot("Você pode digitar o seu bairro, ou escolher a sua regional abaixo.", () => {
      definirAcoes(ETAPA_REGIONAL.opcoes.map((o) => ({ label: o, valor: o })), responder);
    });
    campo.focus({ preventScroll: true });
    return;
  }

  balao.textContent = "Encontrei o endereço. Vou indicar as unidades mais perto.";
  proximas = {
    origem: "endereco",
    descricao: texto,
    cras: dados.cras ? { nome: dados.cras.nome, km: dados.cras.km } : null,
    defensoria: dados.defensoria ? { nome: dados.defensoria.nome, km: dados.defensoria.km } : null
  };
  const unidadeCras = dados.cras ? UNIDADES_CRAS.find((u) => u.nome === dados.cras.nome) : null;
  registrar(unidadeCras ? unidadeCras.regional : "Não sei");
}

/* Bairro digitado: usa a tabela de bairros, quando o endereço não foi achado. */
function tratarBairro(texto) {
  const info = buscarBairro(texto);
  if (info) {
    proximas = {
      origem: "bairro",
      descricao: texto,
      cras: info.cras ? { nome: info.cras, km: null } : null,
      defensoria: info.defensoria ? { nome: info.defensoria, km: null } : null
    };
    responder(info.regional, texto);
  } else {
    usuario(texto);
    bot("Não encontrei esse bairro na minha lista. Escolha a sua regional abaixo:", () => {
      definirAcoes(ETAPA_REGIONAL.opcoes.map((o) => ({ label: o, valor: o })), responder);
    });
  }
}

/* =========================================================================
   CÁLCULO: orientação de possibilidade. NÃO é decisão oficial.
   Cada função devolve: nivel (positivo | analise | nao), titulo, msgs e passos.
   ========================================================================= */
/* Os cálculos ficam internos. O resultado mostra só a orientação, nunca a conta. */
function calcularBPC() {
  const r = respostas;
  const idoso = r.idade >= REGRAS.BPC_IDADE_IDOSO;
  const pcd = r.deficiencia === true && r.impedimento === true && r.duracao === true && r.barreiras === true;
  const titulo = idoso ? "BPC para pessoa idosa" : "BPC para pessoa com deficiência";
  const passos = [
    "Vá ao CRAS mais perto para atualizar o Cadastro Único e iniciar o pedido com a equipe.",
    "Reúna documento com foto, CPF, comprovante de residência e laudos médicos, se houver.",
    "Peça o benefício pelo Meu INSS ou pela central 135."
  ];

  if (!idoso && !pcd) {
    return {
      nivel: "nao", titulo: "BPC / LOAS",
      msgs: ["Pelas respostas, o BPC não parece se aplicar agora. Procure o CRAS para conhecer outros benefícios e serviços."],
      passos: ["Procure o CRAS da sua região para uma orientação completa."]
    };
  }

  const grupo = r.grupo > 0 ? r.grupo : 1;
  const porPessoa = (r.renda || 0) / grupo;
  let nivel = porPessoa <= REGRAS.BPC_LIMITE_PER_CAPITA ? "positivo" : "analise";
  if (porPessoa > REGRAS.BPC_LIMITE_PER_CAPITA * 1.5) nivel = "nao";
  if (r.outroIdoso === true || r.outroBeneficio === true || r.rendaInformal === true || r.cadUnico === false) {
    nivel = nivel === "nao" ? "nao" : "analise";
  }

  const msgs = [nivel === "positivo"
    ? `Pelas respostas, a ${idoso ? "pessoa idosa" : "pessoa com deficiência"} pode ter direito ao BPC. Para confirmar, o próximo passo é dar andamento no CRAS e no INSS.`
    : nivel === "analise"
      ? "Pelas respostas, a pessoa pode ter direito ao BPC, mas o caso precisa ser conferido com calma pela equipe do CRAS ou da Defensoria."
      : "Pelas respostas, o BPC pode não se aplicar agora. Vale conversar com o CRAS sobre outras opções."];
  if (r.resultadoPedido === "Foi aprovado") msgs.push("Se o benefício já foi concedido, confira a situação no Meu INSS.");
  if (r.resultadoPedido === "Está aguardando análise") msgs.push("O pedido está em análise. Acompanhe pelo Meu INSS.");

  return { nivel, titulo, msgs, passos, negativa: r.resultadoPedido === "Foi negado" };
}

function calcularAposentadoria() {
  const r = respostas;
  const rural = r.trabalho === "Principalmente no campo";
  const hibrida = r.trabalho === "Na cidade e no campo";
  const mulher = r.mulher === true;
  const idadeMin = rural ? (mulher ? REGRAS.APOSENT_IDADE_RURAL.mulher : REGRAS.APOSENT_IDADE_RURAL.homem)
    : (mulher ? REGRAS.APOSENT_IDADE_URBANA.mulher : REGRAS.APOSENT_IDADE_URBANA.homem);
  const titulo = "Aposentadoria por idade";
  const passos = [
    "Vá ao CRAS mais perto ou ao INSS e diga que quer pedir a aposentadoria por idade.",
    "Leve documento com foto, CPF e seus comprovantes de trabalho (carteira de trabalho, carnês ou contratos).",
    "Ou peça pelo aplicativo Meu INSS. Se preferir ajuda por telefone, ligue 135."
  ];

  if (r.idade < idadeMin) {
    return {
      nivel: "nao", titulo,
      msgs: [`Ainda não é a idade para essa aposentadoria. Ela começa a valer aos ${idadeMin} anos. Quando chegar lá, procure o CRAS ou o INSS.`],
      passos: ["Guarde seus comprovantes de trabalho. Eles vão ser úteis quando chegar a hora."]
    };
  }

  const contribuiu = r.contribuiu === true;
  if (!contribuiu && !rural && !hibrida) {
    return {
      nivel: "nao", titulo,
      msgs: ["Pelo que você respondeu, essa aposentadoria não parece ser para você agora. Procure o CRAS para conhecer outros benefícios."],
      passos: ["Procure o CRAS da sua região. A equipe ajuda a encontrar o que é possível para você."]
    };
  }

  let nivel = "positivo";
  if (contribuiu && r.anos < REGRAS.APOSENT_ANOS_CARENCIA) nivel = "analise";
  if (r.pendencia === true) nivel = "analise";
  if (rural && !contribuiu && r.docsRurais !== true) nivel = "analise";

  const msgs = [nivel === "positivo"
    ? "Pelo que você respondeu, é possível que você tenha direito à aposentadoria por idade."
    : "Você pode ter direito à aposentadoria por idade, mas faltam algumas informações. Procure o CRAS para verificar juntos."];
  if (hibrida && r.ruralAntigo === true) msgs.push("Você trabalhou na cidade e no campo. O tempo de trabalho no campo também pode contar para a aposentadoria.");
  if (r.anteriorReforma === true) msgs.push("Como você começou a contribuir antes de 2019, pode haver uma regra mais vantajosa. Pergunte no INSS.");
  if (r.resultadoPedido === "Foi aprovado") msgs.push("Se a aposentadoria já foi concedida, confira no Meu INSS.");
  if (r.resultadoPedido === "Está aguardando análise") msgs.push("O pedido está em análise. Acompanhe pelo Meu INSS.");

  return { nivel, titulo, msgs, passos, negativa: r.resultadoPedido === "Foi negado" };
}

function calcularBolsa() {
  const r = respostas;
  const porPessoa = r.pessoas > 0 ? r.renda / r.pessoas : 0;
  const provavel = porPessoa <= REGRAS.BOLSA_LIMITE_PER_CAPITA;
  const msgs = [provavel
    ? "Pelas respostas, a família pode ter direito ao Bolsa Família. Para confirmar, o próximo passo é o Cadastro Único, no CRAS."
    : "Pelas respostas, a família pode não se enquadrar agora no Bolsa Família. Vale conversar com o CRAS, porque as regras podem mudar."];
  if (r.filhos === true) msgs.push("Crianças, adolescentes e gestantes podem ter prioridade no acompanhamento.");
  return {
    nivel: provavel ? "positivo" : "nao",
    titulo: "Bolsa Família",
    msgs,
    passos: [
      "Procure o CRAS para atualizar ou fazer o Cadastro Único.",
      "Leve documento com foto, CPF de todas as pessoas da família e comprovante de residência."
    ]
  };
}

function calcularCras() {
  const precisa = respostas.vulnerabilidade === true;
  return {
    nivel: "positivo",
    selo: "Atendimento recomendado",
    titulo: "Atendimento no CRAS",
    msgs: [precisa
      ? "O CRAS pode acompanhar você e encaminhar para benefícios e serviços."
      : "Você pode procurar o CRAS para se orientar sobre serviços e benefícios disponíveis."],
    passos: ["Vá à unidade da sua região com documento com foto e comprovante de residência."]
  };
}

const CALCULOS = {
  bpc: calcularBPC,
  aposentadoria: calcularAposentadoria,
  bolsa: calcularBolsa,
  cras: calcularCras
};

/* =========================================================================
   DÚVIDAS LIVRES: depois do resultado, a pessoa pode perguntar qualquer coisa.
   A pergunta vai ao servidor (assistente.py), que chama o Gemini.
   ========================================================================= */
async function perguntarDuvida(texto) {
  usuario(texto);
  if (/^(quero|sim|responde|pode|claro)[.!?]*$/i.test(texto.trim())) {
    bot("Claro! Qual é sua dúvida? Posso ajudar a entender o resultado, os documentos ou como solicitar o benefício.");
    return;
  }
  if (/\d{3}\.?\d{3}\.?\d{3}-?\d{2}/.test(texto)) { bot("Por segurança, não informe números de documentos. Reformule sua dúvida sem dados pessoais."); return; }
  bloquearEntrada(true);

  const balao = criarBalao("bot");
  balao.innerHTML = digitandoHtml;

  try {
    const resposta = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mensagem: texto, historico: historicoChat.slice(-6) })
    });
    const dados = await resposta.json();
    if (!resposta.ok) throw new Error(dados.erro || "Erro");

    if (typeof dados.resposta !== "string" || !dados.resposta.trim()) throw new Error("Resposta vazia do assistente.");
    historicoChat.push({ papel: "usuario", texto });
    balao.textContent = dados.resposta;
    historicoChat.push({ papel: "assistente", texto: dados.resposta });
  } catch (erro) {
    balao.textContent = erro.message && erro.message !== "Erro"
      ? erro.message
      : "Não consegui responder agora. Tente de novo em instantes, ou procure o CRAS.";
  }
  bloquearEntrada(false);
  rolar();
}

/* =========================================================================
   ENVIO DO CAMPO DE TEXTO
   ========================================================================= */
$("form-chat").addEventListener("submit", (evento) => {
  evento.preventDefault();
  const texto = campo.value.trim();
  if (!texto) return;

  if (modo === "nome") {
    campo.value = "";
    nomeUsuario = texto.slice(0, 40);
    usuario(texto);
    escolherBeneficio();
    return;
  }

  if (modo === "duvida") {
    campo.value = "";
    perguntarDuvida(texto);
    return;
  }

  if (modo === "pergunta" || modo === "localizacao") {
    const pergunta = modo === "localizacao" ? ETAPA_REGIONAL : perguntasAtivas()[passo];
    if (pergunta.tipo === "endereco") {
      campo.value = "";
      if (etapaBairro) tratarBairro(texto);
      else tratarEndereco(texto);
      return;
    }
    if (pergunta.tipo === "texto") { campo.value = ""; responder(texto.slice(0,120), texto.slice(0,120)); return; }
    if (pergunta.tipo !== "numero") {
      bot("Escolha uma das opções acima, por favor.");
      return;
    }
    const numero = Number(texto.replace(",", "."));
    if (!Number.isFinite(numero) || numero < 0 || (pergunta.id === "idade" && (!Number.isInteger(numero) || numero > 125)) || (["moram","grupo","pessoas"].includes(pergunta.id) && (!Number.isInteger(numero) || numero < 1))) {
      bot("Digite apenas um número, sem letras.");
      return;
    }
    campo.value = "";
    responder(numero, texto);
  }
});

/* =========================================================================
   INÍCIO
   ========================================================================= */
/* Cartões da página: começam o benefício direto no chat (depois do aceite). */
document.querySelectorAll("[data-tema]").forEach((cartao) => {
  cartao.addEventListener("click", () => {
    if (!aceitou) return;
    iniciarConversa(cartao.dataset.tema);
  });
});

$("btn-recomecar").addEventListener("click", () => iniciarConversa());

/* Estado inicial: chat travado e o termo aparece como primeira mensagem. */
/* Começa direto: sem botão de aceite. A saudação e a pergunta do nome aparecem logo. */
aceitou = true;

document.querySelectorAll("[data-tema]").forEach((cartao) => { cartao.disabled = false; });
bloquearEntrada(false);
bot(TEXTO_TERMO, perguntarNome);