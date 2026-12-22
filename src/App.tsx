import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  api,
  type Config,
  type Ensaio,
  type Ilustracao,
  type Localidade,
  type Recorrente,
} from "./api";
import ilustracao1 from "./assets/ilustracao-1";
import ilustracao2 from "./assets/ilustracao-2";
import ilustracao3 from "./assets/ilustracao-3";
import ilustracao4 from "./assets/ilustracao-4";

// Limites dos campos (mesmos da versão original).
const FIELDS = {
  buscarLocalidades: { cidade: { maxLength: 80 } },
  criarRecorrente: {
    localidade: { maxLength: 120 },
    cidade: { maxLength: 80 },
    endereco: { maxLength: 240 },
    titulo: { maxLength: 80 },
    observacao: { maxLength: 300 },
  },
  atualizarTextosConvite: {
    titulo: { maxLength: 80 },
    localidadeTexto: { maxLength: 120 },
    dataHoraTexto: { maxLength: 120 },
    observacao: { maxLength: 300 },
    rodape: { maxLength: 120 },
  },
  salvarConfig: {
    minhaCidade: { maxLength: 80 },
    minhaComum: { maxLength: 120 },
    meuEndereco: { maxLength: 240 },
    grupoWhatsapp: { maxLength: 120 },
  },
};

const ILUSTRACOES = [ilustracao1, ilustracao2, ilustracao3, ilustracao4];
const ILUSTRACAO_ALT =
  "Ilustração de orquestra completa vista de costas, com cordas, madeiras (flautas e clarinetes), metais (trompetes, trompas e trombones) e regente";

const DIAS_SEMANA = [
  "domingo", "segunda-feira", "terça-feira", "quarta-feira",
  "quinta-feira", "sexta-feira", "sábado",
];
const DIAS_CURTOS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const MESES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];
const ORDENS = [
  { valor: 1, rotulo: "1ª" },
  { valor: 2, rotulo: "2ª" },
  { valor: 3, rotulo: "3ª" },
  { valor: 4, rotulo: "4ª" },
  { valor: 5, rotulo: "5ª" },
  { valor: -1, rotulo: "Última" },
];
const HORAS_RAPIDAS = ["09:00", "15:00", "19:00", "19:30", "20:00"];

// Versículos sobre louvar ao Senhor pra descrição do convite (mesma lista do
// servidor em actions.ts — manter as duas iguais).
const VERSICULOS = [
  "“Tudo quanto tem fôlego louve ao Senhor. Louvai ao Senhor.” — Salmos 150:6",
  "“Vinde, cantemos ao Senhor; cantemos com júbilo à rocha da nossa salvação.” — Salmos 95:1",
  "“Celebrai com júbilo ao Senhor, todas as terras. Servi ao Senhor com alegria; e entrai diante dele com canto.” — Salmos 100:1-2",
  "“Cantai-lhe um cântico novo; tocai bem e com júbilo.” — Salmos 33:3",
  "“Cantai-lhe, cantai-lhe salmos; falai de todas as suas maravilhas.” — 1 Crônicas 16:9",
  "“Louvem o seu nome com flauta, cantem-lhe o seu louvor com adufe e harpa.” — Salmos 149:3",
  "“…cantando e salmodiando ao Senhor no vosso coração.” — Efésios 5:19",
  "“…cantando ao Senhor com graça em vosso coração.” — Colossenses 3:16",
  "“Louvai a Deus no seu santuário; louvai-o no firmamento do seu poder.” — Salmos 150:1",
  "“Louvarei ao Senhor em todo o tempo; o seu louvor estará continuamente na minha boca.” — Salmos 34:1",
  "“Celebrai com júbilo ao Senhor, todas as terras; exultai, e cantai alegremente, e cantai louvores.” — Salmos 98:4",
];

/** Sorteia um versículo, diferente do atual quando der. */
function sortearVersiculo(atual?: string): string {
  const opcoes = VERSICULOS.filter((v) => v !== atual);
  const lista = opcoes.length > 0 ? opcoes : VERSICULOS;
  return lista[Math.floor(Math.random() * lista.length)] ?? VERSICULOS[0] ?? "";
}

/** Tira o CEP do endereço (endereço sem CEP em tudo: combo, convite, texto). */
function semCep(endereco: string): string {
  return endereco
    .replace(/\s*[•·,-]?\s*CEP\s*:?\s*\d{5}-?\d{3}\b/gi, "")
    .replace(/\s*[•·]\s*\d{5}-\d{3}\b/g, "")
    .replace(/\s{2,}/g, " ")
    .replace(/\s*[•·,-]\s*$/, "")
    .trim();
}

const RODAPE_PADRAO = "Deus abençoe a todos 🙏";

function tituloPadrao(e: Ensaio): string {
  return e.tipo === "regional" ? "Ensaio Musical Regional" : "Ensaio Musical";
}
function dataHoraPadrao(e: Ensaio): string {
  return `${diaSemana(e.data)}, ${dataLonga(e.data)} às ${e.hora}`;
}
/** Textos que aparecem no convite: editado na tela do convite ou padrão automático. */
function textosConvite(e: Ensaio) {
  return {
    titulo: e.titulo ?? tituloPadrao(e),
    localidade: e.localidadeTexto ?? e.localidade,
    dataHora: e.dataHoraTexto, // null = mostra data e hora separadas, do cadastro
    rodape: e.rodape ?? RODAPE_PADRAO,
  };
}

function rotuloOrdem(ordem: number, diaSemana: number): string {
  const masculino = diaSemana === 0 || diaSemana === 6;
  if (ordem === -1) return masculino ? "Último" : "Última";
  const base = ORDENS.find((o) => o.valor === ordem)?.rotulo ?? "Última";
  return masculino ? base.replace("ª", "º") : base;
}

/** Como o ensaio acontece, em palavras simples. Ex.: "Último domingo de dezembro de 2026 às 09:00". */
function descricaoQuando(r: {
  padrao: "semanal" | "mensal";
  diaSemana: number;
  ordemMes: number | null;
  unico: boolean;
  mesUnico: number | null;
  anoUnico: number | null;
  hora: string;
}): string {
  const dia = DIAS_SEMANA[r.diaSemana] ?? "";
  if (r.unico) {
    const mes = MESES[(r.mesUnico ?? 1) - 1] ?? "";
    return `${rotuloOrdem(r.ordemMes ?? -1, r.diaSemana)} ${dia} de ${mes} de ${r.anoUnico ?? ""} às ${r.hora} · único, não repete`;
  }
  if (r.padrao === "semanal") {
    const todo = r.diaSemana === 0 || r.diaSemana === 6 ? "Todo" : "Toda";
    return `${todo} ${dia} às ${r.hora}`;
  }
  return `${rotuloOrdem(r.ordemMes ?? -1, r.diaSemana)} ${dia} do mês às ${r.hora}`;
}

function isoDe(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Data de um dia da semana numa ordem do mês; null se a ordem não existe no mês. */
function dataNoMes(ano: number, mes0: number, ordem: number, diaSemana: number): Date | null {
  if (ordem === -1) {
    const ultimoDia = new Date(ano, mes0 + 1, 0);
    const diff = (ultimoDia.getDay() - diaSemana + 7) % 7;
    return new Date(ano, mes0, ultimoDia.getDate() - diff);
  }
  const primeiro = new Date(ano, mes0, 1);
  const diff = (diaSemana - primeiro.getDay() + 7) % 7;
  const dia = 1 + diff + (ordem - 1) * 7;
  return dia <= new Date(ano, mes0 + 1, 0).getDate() ? new Date(ano, mes0, dia) : null;
}

/** Está em férias hoje? (feriasAte = último dia das férias) */
function emFerias(r: { feriasAte: string | null }): boolean {
  return r.feriasAte != null && hojeISO() <= r.feriasAte;
}

/**
 * Data da próxima vez que o ensaio acontece; único = a data dele (mesmo se já
 * passou). Em férias, ocorrências até o fim das férias não acontecem: a
 * próxima é a primeira depois delas.
 */
function proximaData(r: {
  padrao: "semanal" | "mensal";
  diaSemana: number;
  ordemMes: number | null;
  unico: boolean;
  mesUnico: number | null;
  anoUnico: number | null;
  feriasAte?: string | null;
}): string {
  if (r.unico && r.mesUnico != null && r.anoUnico != null) {
    const data =
      dataNoMes(r.anoUnico, r.mesUnico - 1, r.ordemMes ?? -1, r.diaSemana) ??
      dataNoMes(r.anoUnico, r.mesUnico - 1, -1, r.diaSemana);
    return data ? isoDe(data) : hojeISO();
  }
  const hoje = hojeISO();
  const apartirDe =
    r.feriasAte && r.feriasAte >= hoje
      ? isoDe(new Date(dataLocal(r.feriasAte).getTime() + 86_400_000))
      : hoje;
  const base = dataLocal(apartirDe);
  if (r.padrao === "semanal") {
    const diff = (r.diaSemana - base.getDay() + 7) % 7;
    base.setDate(base.getDate() + diff);
    return isoDe(base);
  }
  for (let desloc = 0; desloc < 24; desloc++) {
    const candidato = dataNoMes(
      base.getFullYear(),
      base.getMonth() + desloc,
      r.ordemMes ?? -1,
      r.diaSemana,
    );
    if (candidato && isoDe(candidato) >= apartirDe) return isoDe(candidato);
  }
  return apartirDe;
}

/** Fundo do convite: imagem do aparelho, senão ilustração gerada/fixa. */
function fundoSrc(ensaio: Ensaio, ilustracoes: Ilustracao[]): string {
  if (ensaio.fundoProprio) return ensaio.fundoProprio;
  const gerada = ilustracoes.find((i) => i.id === ensaio.ilustracaoId);
  return gerada?.url ?? ILUSTRACOES[ensaio.foto % ILUSTRACOES.length] ?? ilustracao1;
}

/**
 * Prepara a imagem escolhida do aparelho como fundo: recorte central
 * preenchendo 9:16 (formato do folder 1080×1920) e JPEG reduzido pra
 * caber no localStorage deste aparelho sem estourar a cota.
 */
async function prepararFundoProprio(arquivo: File): Promise<string> {
  if (!arquivo.type.startsWith("image/")) {
    throw new Error("Escolha uma imagem (foto ou ilustração).");
  }
  let bitmap: ImageBitmap | null = null;
  let img: HTMLImageElement | null = null;
  let urlLocal = "";
  try {
    try {
      bitmap = await createImageBitmap(arquivo, { imageOrientation: "from-image" });
    } catch {
      urlLocal = URL.createObjectURL(arquivo);
      img = new Image();
      img.src = urlLocal;
      await img.decode();
    }
    const larguraFonte = bitmap?.width ?? img?.naturalWidth ?? 0;
    const alturaFonte = bitmap?.height ?? img?.naturalHeight ?? 0;
    if (!larguraFonte || !alturaFonte) throw new Error("imagem");
    // Recorte central 9:16 da fonte.
    const alvo = 9 / 16;
    let sw = larguraFonte;
    let sh = alturaFonte;
    if (larguraFonte / alturaFonte > alvo) sw = Math.round(alturaFonte * alvo);
    else sh = Math.round(larguraFonte / alvo);
    const sx = Math.round((larguraFonte - sw) / 2);
    const sy = Math.round((alturaFonte - sh) / 2);
    const fonte: CanvasImageSource = bitmap ?? (img as HTMLImageElement);
    // Reduz até caber: começa 900×1600 e desce qualidade/tamanho se preciso.
    for (const [w, q] of [
      [900, 0.82],
      [810, 0.78],
      [720, 0.74],
      [630, 0.7],
      [540, 0.66],
    ] as const) {
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = Math.round((w * 16) / 9);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("canvas");
      ctx.drawImage(fonte, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/jpeg", q);
      if (dataUrl.length <= 450_000) return dataUrl;
    }
    throw new Error("grande");
  } finally {
    bitmap?.close();
    if (urlLocal) URL.revokeObjectURL(urlLocal);
  }
}

type Tela =
  | { nome: "ensaios" }
  | { nome: "form"; ensaio: Ensaio | null; recorrente: Recorrente | null; duplicar: boolean }
  | { nome: "convite"; id: number }
  | { nome: "enviar"; id: number }
  | { nome: "config" };

const UFS = [
  "AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB",
  "PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO",
];

function dataLocal(data: string): Date {
  return new Date(`${data}T12:00:00`);
}
function diaSemana(data: string): string {
  const s = dataLocal(data).toLocaleDateString("pt-BR", { weekday: "long" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}
function dataCurta(data: string): string {
  return dataLocal(data).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}
function dataLonga(data: string): string {
  return dataLocal(data).toLocaleDateString("pt-BR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}
function diaAnterior(data: string): string {
  const d = dataLocal(data);
  d.setDate(d.getDate() - 1);
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}
function hojeISO(): string {
  return isoDe(new Date());
}
/** "Hoje", "Amanhã" ou "em N dias" pra data futura próxima. */
function quandoChip(data: string): string | null {
  const diff = Math.round(
    (dataLocal(data).getTime() - dataLocal(hojeISO()).getTime()) / 86_400_000,
  );
  if (diff === 0) return "Hoje";
  if (diff === 1) return "Amanhã";
  if (diff > 1 && diff <= 30) return `em ${diff} dias`;
  return null;
}
function linkMapa(e: Ensaio): string {
  const q =
    e.latitude != null && e.longitude != null
      ? `${e.latitude},${e.longitude}`
      : `Congregação Cristã ${e.localidade} ${semCep(e.endereco)} ${e.cidade} ${e.uf}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}
function textoConvite(e: Ensaio): string {
  const textos = textosConvite(e);
  const linhas: string[] = [];
  if (textos.titulo) linhas.push(`🎻 *${textos.titulo}*`, ``);
  linhas.push(
    textos.localidade
      ? `📍 *${textos.localidade}* — ${e.cidade}/${e.uf}`
      : `📍 ${e.cidade}/${e.uf}`,
  );
  const endereco = semCep(e.endereco);
  if (endereco) linhas.push(endereco);
  if (textos.dataHora != null) {
    if (textos.dataHora) linhas.push(`📅 ${textos.dataHora}`);
  } else {
    linhas.push(`📅 ${diaSemana(e.data)}, ${dataLonga(e.data)}`, `🕐 Às ${e.hora}`);
  }
  if (e.observacao) linhas.push(``, e.observacao);
  linhas.push(``, `Mapa: ${linkMapa(e)}`);
  if (textos.rodape) linhas.push(``, textos.rodape);
  return linhas.join("\n");
}

function escaparIcs(texto: string): string {
  return texto
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

/**
 * Lembrete 1 dia antes no calendário do celular (.ics com alarme -1 dia).
 * O site não manda aviso sozinho: quem avisa é o calendário da pessoa.
 */
function baixarLembreteCalendario(args: {
  uid: string;
  titulo: string;
  local: string;
  descricao: string;
  data: string;
  hora: string;
}): void {
  const inicio = `${args.data.replace(/-/g, "")}T${args.hora.replace(":", "")}00`;
  const fimData = dataLocal(args.data);
  const [h = 19, m = 30] = args.hora.split(":").map(Number);
  fimData.setHours(h + 2, m, 0, 0);
  const p = (n: number) => String(n).padStart(2, "0");
  const fim = `${fimData.getFullYear()}${p(fimData.getMonth() + 1)}${p(fimData.getDate())}T${p(fimData.getHours())}${p(fimData.getMinutes())}00`;
  const agora = new Date();
  const carimbo = `${agora.getUTCFullYear()}${p(agora.getUTCMonth() + 1)}${p(agora.getUTCDate())}T${p(agora.getUTCHours())}${p(agora.getUTCMinutes())}${p(agora.getUTCSeconds())}Z`;
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Cadastro de Ensaio//Convite//PT-BR",
    "BEGIN:VEVENT",
    `UID:${args.uid}@cadastro-de-ensaio`,
    `DTSTAMP:${carimbo}`,
    `DTSTART:${inicio}`,
    `DTEND:${fim}`,
    `SUMMARY:${escaparIcs(args.titulo)}`,
    `LOCATION:${escaparIcs(args.local)}`,
    `DESCRIPTION:${escaparIcs(args.descricao)}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escaparIcs(`Amanhã tem ensaio: ${args.titulo}`)}`,
    "TRIGGER:-P1D",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `lembrete-ensaio-${args.data}.ics`;
  a.click();
  URL.revokeObjectURL(url);
}

// Última igreja usada, pra cadastrar o próximo ensaio com um toque.
type UltimaIgreja = {
  localidade: string;
  cidade: string;
  uf: string;
  endereco: string;
  latitude: number | null;
  longitude: number | null;
  minhaLocalidade: boolean;
};
const CHAVE_ULTIMA = "cadastro-ensaio:ultima-igreja";
function lerUltimaIgreja(): UltimaIgreja | null {
  try {
    const bruto = window.localStorage.getItem(CHAVE_ULTIMA);
    if (!bruto) return null;
    const parsed = JSON.parse(bruto) as UltimaIgreja;
    return parsed.localidade && parsed.cidade
      ? { ...parsed, endereco: semCep(parsed.endereco ?? "") }
      : null;
  } catch {
    return null;
  }
}
function guardarUltimaIgreja(igreja: UltimaIgreja) {
  try {
    window.localStorage.setItem(CHAVE_ULTIMA, JSON.stringify(igreja));
  } catch {
    // sem armazenamento: segue sem o atalho
  }
}

const btnPrimario =
  "rounded-xl bg-[var(--accent)] px-5 py-3 font-semibold text-[var(--on-accent)] disabled:opacity-50";
const btnSecundario =
  "rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 font-medium text-[var(--text)] disabled:opacity-50";
const inputCls =
  "w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-[var(--text)] outline-none focus:border-[var(--accent)]";
const rotulo = "mb-1 block text-sm font-medium text-[var(--dim)]";

export function App() {
  const queryClient = useQueryClient();
  const [tela, setTela] = useState<Tela>({ nome: "ensaios" });
  const [formNonce, setFormNonce] = useState(0);
  const dados = useQuery({ queryKey: ["dados"], queryFn: () => api.listar({}) });
  const invalidar = () => queryClient.invalidateQueries({ queryKey: ["dados"] });

  const ensaios = dados.data?.ensaios ?? [];
  const recorrentes = dados.data?.recorrentes ?? [];
  const ilustracoes = dados.data?.ilustracoes ?? [];
  const config = dados.data?.config;
  const ensaioAtual =
    tela.nome === "convite" || tela.nome === "enviar"
      ? ensaios.find((e) => e.id === tela.id)
      : undefined;

  const abrirNovo = () => {
    setFormNonce((n) => n + 1);
    setTela({ nome: "form", ensaio: null, recorrente: null, duplicar: false });
  };
  const abrirForm = (ensaio: Ensaio | null, recorrente: Recorrente | null, duplicar: boolean) => {
    setFormNonce((n) => n + 1);
    setTela({ nome: "form", ensaio, recorrente, duplicar });
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <main className="mx-auto w-full max-w-2xl px-4 pb-28 lg:max-w-5xl">
        {dados.isPending && <p className="py-16 text-center text-[var(--dim)]">Carregando…</p>}
        {dados.error && (
          <div className="py-16 text-center">
            <p className="mb-4">Não consegui carregar os ensaios.</p>
            <button type="button" className={btnPrimario} onClick={() => dados.refetch()}>
              Tentar de novo
            </button>
          </div>
        )}
        {dados.data && config && tela.nome === "ensaios" && (
          <TelaEnsaios
            ensaios={ensaios}
            recorrentes={recorrentes}
            ilustracoes={ilustracoes}
            config={config}
            onNovo={abrirNovo}
            onAbrir={(id) => setTela({ nome: "convite", id })}
            onEditarEnsaio={(e) => abrirForm(e, null, false)}
            onDuplicarEnsaio={(e) => abrirForm(e, null, true)}
            onEditarRecorrente={(r) => abrirForm(null, r, false)}
            onDuplicarRecorrente={(r) => abrirForm(null, r, true)}
            invalidar={invalidar}
          />
        )}
        {dados.data && config && tela.nome === "form" && (
          <TelaForm
            key={formNonce}
            ensaio={tela.ensaio}
            recorrente={tela.recorrente}
            duplicar={tela.duplicar}
            config={config}
            onVoltar={() => setTela({ nome: "ensaios" })}
            onVerCadastrados={() => setTela({ nome: "ensaios" })}
            onAbrirConvite={(id) => setTela({ nome: "convite", id })}
            invalidar={invalidar}
          />
        )}
        {dados.data && config && tela.nome === "convite" && ensaioAtual && (
          <TelaConvite
            ensaio={ensaioAtual}
            ilustracoes={ilustracoes}
            tituloCadastro={
              recorrentes.find((r) => r.id === ensaioAtual.recorrenteId)?.titulo ?? null
            }
            onVoltar={() => setTela({ nome: "ensaios" })}
            onEnviar={() => setTela({ nome: "enviar", id: ensaioAtual.id })}
            onEditar={() => abrirForm(ensaioAtual, null, false)}
            invalidar={invalidar}
          />
        )}
        {dados.data && config && tela.nome === "enviar" && ensaioAtual && (
          <TelaEnviar
            ensaio={ensaioAtual}
            ilustracoes={ilustracoes}
            config={config}
            onVoltar={() => setTela({ nome: "convite", id: ensaioAtual.id })}
            onConfig={() => setTela({ nome: "config" })}
            invalidar={invalidar}
          />
        )}
        {dados.data && config && tela.nome === "config" && (
          <TelaConfig
            config={config}
            ensaios={ensaios}
            recorrentes={recorrentes}
            onAbrirConvite={(id) => setTela({ nome: "convite", id })}
            onEditarRecorrente={(r) => abrirForm(null, r, false)}
            onDuplicarRecorrente={(r) => abrirForm(null, r, true)}
            onNovo={abrirNovo}
            invalidar={invalidar}
          />
        )}
      </main>

      <nav
        aria-label="Navegação principal"
        className="pb-safe fixed inset-x-0 bottom-0 border-t border-[var(--border)] bg-[var(--surface)]"
      >
        <div className="mx-auto grid max-w-2xl grid-cols-3 lg:max-w-5xl">
          {(
            [
              { rotulo: "Ensaios", ativo: tela.nome === "ensaios" || tela.nome === "convite" || tela.nome === "enviar", ir: () => setTela({ nome: "ensaios" }) },
              { rotulo: "+ Novo ensaio", ativo: tela.nome === "form", ir: abrirNovo },
              { rotulo: "Minha localidade", ativo: tela.nome === "config", ir: () => setTela({ nome: "config" }) },
            ] as const
          ).map((item) => (
            <button
              key={item.rotulo}
              type="button"
              aria-current={item.ativo ? "page" : undefined}
              onClick={item.ir}
              className={`px-2 py-3.5 text-sm font-semibold ${
                item.ativo ? "text-[var(--accent)]" : "text-[var(--dim)]"
              }`}
            >
              {item.rotulo}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}

function Cabecalho({ titulo, sub }: { titulo: string; sub?: string }) {
  return (
    <header className="pb-4 pt-6">
      <h1 className="font-folder text-3xl font-bold">{titulo}</h1>
      {sub && <p className="mt-1 text-sm text-[var(--dim)]">{sub}</p>}
    </header>
  );
}

function SeloStatus({ status }: { status: Ensaio["statusEnvio"] }) {
  const mapa = {
    pendente: "Convite pendente",
    aprovado: "Aprovado p/ enviar",
    enviado: "Enviado ✓",
  } as const;
  const cor =
    status === "enviado"
      ? "bg-green-100 text-green-900"
      : status === "aprovado"
        ? "bg-amber-100 text-amber-900"
        : "bg-[var(--space-surface-alt)] text-[var(--dim)]";
  return (
    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${cor}`}>
      {mapa[status]}
    </span>
  );
}

function Selo({ children }: { children: string }) {
  return (
    <span className="rounded-full bg-[var(--space-surface-alt)] px-2.5 py-1 text-xs font-semibold">
      {children}
    </span>
  );
}

/** Faixa "excluído · Desfazer" depois de uma exclusão confirmada. */
function FaixaDesfazer({
  texto,
  onDesfazer,
  onFechar,
  ocupado,
}: {
  texto: string;
  onDesfazer: () => void;
  onFechar: () => void;
  ocupado: boolean;
}) {
  return (
    <div
      role="status"
      className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3"
    >
      <p className="text-sm">{texto}</p>
      <span className="ml-auto flex gap-1">
        <button
          type="button"
          className="rounded-lg px-3 py-2 text-sm font-semibold text-[var(--accent)] disabled:opacity-50"
          disabled={ocupado}
          onClick={onDesfazer}
        >
          Desfazer
        </button>
        <button
          type="button"
          aria-label="Fechar aviso"
          className="rounded-lg px-3 py-2 text-sm font-medium text-[var(--dim)]"
          onClick={onFechar}
        >
          ✕
        </button>
      </span>
    </div>
  );
}

function TelaEnsaios({
  ensaios,
  recorrentes,
  ilustracoes,
  config,
  onNovo,
  onAbrir,
  onEditarEnsaio,
  onDuplicarEnsaio,
  onEditarRecorrente,
  onDuplicarRecorrente,
  invalidar,
}: {
  ensaios: Ensaio[];
  recorrentes: Recorrente[];
  ilustracoes: Ilustracao[];
  config: Config;
  onNovo: () => void;
  onAbrir: (id: number) => void;
  onEditarEnsaio: (e: Ensaio) => void;
  onDuplicarEnsaio: (e: Ensaio) => void;
  onEditarRecorrente: (r: Recorrente) => void;
  onDuplicarRecorrente: (r: Recorrente) => void;
  invalidar: () => void;
}) {
  const hoje = hojeISO();
  const proximos = ensaios.filter((e) => e.data >= hoje);
  const passados = ensaios.filter((e) => e.data < hoje).reverse();
  // Próxima vez de cada ensaio cadastrado, sem repetir convite já gerado
  // e sem mostrar único que já passou.
  const ocorrencias = recorrentes
    .filter((r) => r.ativo)
    .map((r) => ({ recorrente: r, data: proximaData(r) }))
    .filter(
      ({ recorrente, data }) =>
        data >= hoje &&
        !ensaios.some((e) => e.recorrenteId === recorrente.id && e.data === data),
    );
  const gerarConvite = useMutation({
    mutationFn: (recorrenteId: number) => api.gerarConviteOcorrencia({ recorrenteId }),
    onSuccess: (r) => {
      invalidar();
      onAbrir(r.ensaio.id);
    },
  });
  const [mostrarPassados, setMostrarPassados] = useState(false);
  const [confirmarExcluir, setConfirmarExcluir] = useState<number | null>(null);
  const [excluido, setExcluido] = useState<Ensaio | null>(null);
  const excluir = useMutation({
    mutationFn: (e: Ensaio) => api.excluirEnsaio({ id: e.id }),
    onSuccess: (_r, e) => {
      setConfirmarExcluir(null);
      setExcluido(e);
      invalidar();
    },
  });
  const restaurar = useMutation({
    mutationFn: (e: Ensaio) => api.restaurarEnsaio({ ensaio: e }),
    onSuccess: () => {
      setExcluido(null);
      invalidar();
    },
  });

  const cartao = (e: Ensaio) => (
    <article
      key={e.id}
      className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]"
    >
      <button
        type="button"
        onClick={() => onAbrir(e.id)}
        aria-label={`Abrir convite do ensaio em ${e.localidade}, ${dataCurta(e.data)}`}
        className="block w-full text-left"
      >
        <span className="relative block h-36">
          <img
            src={fundoSrc(e, ilustracoes)}
            alt={ILUSTRACAO_ALT}
            className="h-full w-full object-cover"
          />
          <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-4 pb-3 pt-10 text-white">
            <span className="font-folder block text-xl font-bold leading-tight">
              {e.localidade} · {e.cidade}/{e.uf}
            </span>
            <span className="text-sm text-white/90">
              {diaSemana(e.data)}, {dataCurta(e.data)} às {e.hora}
              {e.tipo === "regional" ? " · Regional" : ""}
            </span>
          </span>
        </span>
      </button>
      <div className="flex flex-wrap items-center gap-2 px-4 py-3">
        {quandoChip(e.data) && <Selo>{quandoChip(e.data) ?? ""}</Selo>}
        <SeloStatus status={e.statusEnvio} />
        {e.minhaLocalidade && <Selo>Minha localidade</Selo>}
        {e.minhaLocalidade && config.lembreteDiaAntes && e.data >= hoje && (
          <Selo>{`🔔 Lembrete ${diaAnterior(e.data)}`}</Selo>
        )}
        <span className="ml-auto flex flex-wrap gap-1">
          <button
            type="button"
            className="rounded-lg px-3 py-2 text-sm font-medium text-[var(--dim)]"
            onClick={() => onEditarEnsaio(e)}
            aria-label={`Editar convite do ensaio em ${e.localidade}`}
          >
            Editar
          </button>
          <button
            type="button"
            className="rounded-lg px-3 py-2 text-sm font-medium text-[var(--dim)]"
            onClick={() => onDuplicarEnsaio(e)}
            aria-label={`Duplicar ensaio em ${e.localidade}`}
          >
            Duplicar
          </button>
          {confirmarExcluir === e.id ? (
            <button
              type="button"
              className="rounded-lg bg-red-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
              disabled={excluir.isPending}
              onClick={() => excluir.mutate(e)}
            >
              Excluir mesmo?
            </button>
          ) : (
            <button
              type="button"
              className="rounded-lg px-3 py-2 text-sm font-medium text-red-700"
              onClick={() => setConfirmarExcluir(e.id)}
              aria-label={`Excluir convite do ensaio em ${e.localidade}`}
            >
              Excluir
            </button>
          )}
        </span>
      </div>
    </article>
  );

  const cartaoOcorrencia = (r: Recorrente, data: string) => (
    <article
      key={`rec-${r.id}`}
      className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]"
    >
      <div className="relative block h-36">
        <img
          src={ILUSTRACOES[r.id % ILUSTRACOES.length]}
          alt={ILUSTRACAO_ALT}
          className="h-full w-full object-cover"
        />
        <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-4 pb-3 pt-10 text-white">
          <span className="font-folder block text-xl font-bold leading-tight">
            {r.localidade} · {r.cidade}/{r.uf}
          </span>
          <span className="text-sm text-white/90">
            {diaSemana(data)}, {dataCurta(data)} às {r.hora}
            {r.tipo === "regional" ? " · Regional" : ""}
          </span>
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2 px-4 py-3">
        {emFerias(r) && r.feriasAte ? (
          <Selo>{`🏖️ Em férias até ${dataCurta(r.feriasAte)}`}</Selo>
        ) : (
          quandoChip(data) && <Selo>{quandoChip(data) ?? ""}</Selo>
        )}
        <Selo>{r.unico ? "📌 Único, não repete" : `🔁 ${descricaoQuando(r)}`}</Selo>
        {r.minhaLocalidade && <Selo>Minha localidade</Selo>}
        {r.minhaLocalidade && config.lembreteDiaAntes && !emFerias(r) && (
          <Selo>{`🔔 Lembrete ${diaAnterior(data)}`}</Selo>
        )}
        <span className="ml-auto flex flex-wrap gap-1">
          <button
            type="button"
            className="rounded-lg px-3 py-2 text-sm font-medium text-[var(--dim)]"
            onClick={() => onEditarRecorrente(r)}
            aria-label={`Editar ensaio em ${r.localidade}`}
          >
            Editar
          </button>
          <button
            type="button"
            className="rounded-lg px-3 py-2 text-sm font-medium text-[var(--dim)]"
            onClick={() => onDuplicarRecorrente(r)}
            aria-label={`Duplicar ensaio em ${r.localidade}`}
          >
            Duplicar
          </button>
          {emFerias(r) ? (
            <span className="rounded-xl bg-[var(--space-surface-alt)] px-4 py-2 text-sm font-semibold text-[var(--dim)]">
              Convite quando voltar
            </span>
          ) : (
            <button
              type="button"
              className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50"
              disabled={gerarConvite.isPending}
              onClick={() => gerarConvite.mutate(r.id)}
              aria-label={`Gerar convite do ensaio em ${r.localidade}, ${dataCurta(data)}`}
            >
              Gerar convite
            </button>
          )}
        </span>
      </div>
    </article>
  );

  const listaProximos = [
    ...proximos.map((e) => ({ data: e.data, hora: e.hora, no: cartao(e) })),
    ...ocorrencias.map(({ recorrente, data }) => ({
      data,
      hora: recorrente.hora,
      no: cartaoOcorrencia(recorrente, data),
    })),
  ].sort((a, b) => `${a.data}T${a.hora}`.localeCompare(`${b.data}T${b.hora}`));

  return (
    <>
      <Cabecalho
        titulo="Ensaios"
        sub="Cadastre o ensaio uma vez e gere o convite pronto pra enviar no WhatsApp dos músicos."
      />
      {excluido && (
        <FaixaDesfazer
          texto={`Convite de ${excluido.localidade} (${dataCurta(excluido.data)}) excluído.`}
          ocupado={restaurar.isPending}
          onDesfazer={() => restaurar.mutate(excluido)}
          onFechar={() => setExcluido(null)}
        />
      )}
      {listaProximos.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border)] px-5 py-10 text-center">
          <p className="font-folder text-xl font-bold">Nenhum ensaio cadastrado</p>
          <p className="mx-auto mt-2 max-w-sm text-sm text-[var(--dim)]">
            Cadastre o ensaio uma vez — toda semana, uma vez por mês ou uma vez só —
            e gere o convite quando chegar perto. A igreja é buscada no relatório da CCB.
          </p>
          <button type="button" className={`${btnPrimario} mt-5`} onClick={onNovo}>
            + Cadastrar ensaio
          </button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {listaProximos.map((item) => item.no)}
        </div>
      )}
      {gerarConvite.isError && (
        <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-900">
          Não consegui gerar o convite agora. Tente de novo.
        </p>
      )}
      {passados.length > 0 && (
        <div className="mt-8">
          <button
            type="button"
            className="text-sm font-semibold text-[var(--dim)]"
            aria-expanded={mostrarPassados}
            onClick={() => setMostrarPassados((v) => !v)}
          >
            {mostrarPassados ? "▾" : "▸"} Ensaios que já passaram ({passados.length})
          </button>
          {mostrarPassados && (
            <div className="mt-3 grid gap-4 opacity-75 sm:grid-cols-2 lg:grid-cols-3">
              {passados.map(cartao)}
            </div>
          )}
        </div>
      )}
    </>
  );
}

/** Ordem do mês de uma data (última ocorrência vira "Última"). */
function ordemDeData(data: string): number {
  const d = dataLocal(data);
  const ordem = Math.ceil(d.getDate() / 7);
  const ehUltima = d.getDate() + 7 > new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  return ehUltima && ordem >= 4 ? -1 : ordem;
}

/** Mês/ano padrão do ensaio único: o próximo mês em que a data ainda não passou. */
function mesAnoPadraoUnico(ordem: number, diaSemana: number): { mes: number; ano: number } {
  const hoje = new Date();
  for (let desloc = 0; desloc < 13; desloc++) {
    const ref = new Date(hoje.getFullYear(), hoje.getMonth() + desloc, 1);
    const data =
      dataNoMes(ref.getFullYear(), ref.getMonth(), ordem, diaSemana) ??
      dataNoMes(ref.getFullYear(), ref.getMonth(), -1, diaSemana);
    if (data && isoDe(data) >= hojeISO()) {
      return { mes: ref.getMonth() + 1, ano: ref.getFullYear() };
    }
  }
  return { mes: hoje.getMonth() + 1, ano: hoje.getFullYear() };
}

function TelaForm({
  ensaio,
  recorrente,
  duplicar,
  config,
  onVoltar,
  onVerCadastrados,
  onAbrirConvite,
  invalidar,
}: {
  ensaio: Ensaio | null;
  recorrente: Recorrente | null;
  duplicar: boolean;
  config: Config;
  onVoltar: () => void;
  onVerCadastrados: () => void;
  onAbrirConvite: (id: number) => void;
  invalidar: () => void;
}) {
  const editandoConvite = ensaio != null && !duplicar;
  const editandoCadastro = recorrente != null && !duplicar;
  const base = recorrente ?? ensaio;
  const [ultima, setUltima] = useState<UltimaIgreja | null>(() =>
    base ? null : lerUltimaIgreja(),
  );

  const [passo, setPasso] = useState(1);
  const [sucesso, setSucesso] = useState<{ recorrente: Recorrente; resumo: string } | null>(null);

  // Passo 1 — onde
  const [cidadeBusca, setCidadeBusca] = useState(
    base?.cidade ?? ultima?.cidade ?? config.minhaCidade,
  );
  const [ufBusca, setUfBusca] = useState(base?.uf ?? ultima?.uf ?? config.minhaUf ?? "SP");
  const [resultados, setResultados] = useState<Localidade[] | null>(null);
  const [comboSel, setComboSel] = useState(-1);
  const [erroBusca, setErroBusca] = useState("");
  const [manual, setManual] = useState(false);
  const [escolhida, setEscolhida] = useState(Boolean(base));
  const [localidade, setLocalidade] = useState(base?.localidade ?? "");
  const [cidade, setCidade] = useState(base?.cidade ?? "");
  const [uf, setUf] = useState(base?.uf ?? "SP");
  const [endereco, setEndereco] = useState(semCep(base?.endereco ?? ""));
  const [coords, setCoords] = useState<{ lat: number | null; lng: number | null }>({
    lat: base?.latitude ?? null,
    lng: base?.longitude ?? null,
  });
  const [minha, setMinha] = useState(base?.minhaLocalidade ?? false);

  // Passo 2 — quando
  const [padrao, setPadrao] = useState<"semanal" | "mensal">(
    recorrente?.padrao ?? (ensaio ? "mensal" : "semanal"),
  );
  const [unico, setUnico] = useState(recorrente?.unico ?? Boolean(ensaio));
  const [diaSemanaSel, setDiaSemanaSel] = useState(
    recorrente?.diaSemana ?? (ensaio ? dataLocal(ensaio.data).getDay() : 2),
  );
  const [ordemMes, setOrdemMes] = useState(
    recorrente?.ordemMes ?? (ensaio ? ordemDeData(ensaio.data) : -1),
  );
  const mesAnoInicial = ensaio
    ? { mes: dataLocal(ensaio.data).getMonth() + 1, ano: dataLocal(ensaio.data).getFullYear() }
    : recorrente?.mesUnico != null && recorrente?.anoUnico != null
      ? { mes: recorrente.mesUnico, ano: recorrente.anoUnico }
      : mesAnoPadraoUnico(-1, 2);
  const [mesUnico, setMesUnico] = useState(mesAnoInicial.mes);
  const [anoUnico, setAnoUnico] = useState(mesAnoInicial.ano);
  const [hora, setHora] = useState(base?.hora ?? "19:30");

  // Passo 3 — conferir
  const [tipo, setTipo] = useState<"local" | "regional">(base?.tipo ?? "local");
  const [observacao, setObservacao] = useState(() =>
    base?.observacao?.trim() ? base.observacao : sortearVersiculo(),
  );
  const [tituloConvite, setTituloConvite] = useState(
    recorrente?.titulo ?? ensaio?.titulo ?? "",
  );
  const [ferias, setFerias] = useState(Boolean(recorrente?.feriasAte));
  const [feriasAte, setFeriasAte] = useState(recorrente?.feriasAte ?? "");
  const [erro, setErro] = useState("");

  const quando = {
    padrao: unico ? ("mensal" as const) : padrao,
    diaSemana: diaSemanaSel,
    ordemMes: unico || padrao === "mensal" ? ordemMes : null,
    unico,
    mesUnico: unico ? mesUnico : null,
    anoUnico: unico ? anoUnico : null,
    feriasAte: !unico && ferias && feriasAte ? feriasAte : null,
    hora,
  };
  const dataPrevista = proximaData(quando);
  const unicoPassou = unico && dataPrevista < hojeISO() && !editandoConvite;
  const descricao = descricaoQuando(quando);

  const escolher = (loc: Localidade, indice: number) => {
    setComboSel(indice);
    setLocalidade(loc.nome);
    setCidade(loc.cidade);
    setUf(loc.uf);
    setEndereco(semCep(loc.endereco));
    setCoords({ lat: loc.latitude, lng: loc.longitude });
    const ehMinha =
      config.minhaComum.trim() !== "" &&
      loc.nome.trim().toLowerCase() === config.minhaComum.trim().toLowerCase() &&
      loc.cidade.trim().toLowerCase() === config.minhaCidade.trim().toLowerCase();
    setMinha(ehMinha);
    setEscolhida(true);
    setManual(false);
    setErro("");
  };

  const buscar = useMutation({
    mutationFn: () => api.buscarLocalidades({ cidade: cidadeBusca.trim(), uf: ufBusca || "SP" }),
    onSuccess: (r) => {
      if (r.ok) {
        setResultados(r.localidades);
        setErroBusca("");
        const unica = r.localidades.length === 1 ? r.localidades[0] : undefined;
        if (unica) escolher(unica, 0);
        else setComboSel(-1);
      } else {
        setResultados([]);
        setErroBusca(r.erro ?? "Não achei igrejas nessa cidade.");
      }
    },
    onError: () => setErroBusca("Não consegui consultar agora. Tente de novo ou escreva na mão."),
  });

  const usarUltima = () => {
    if (!ultima) return;
    setLocalidade(ultima.localidade);
    setCidade(ultima.cidade);
    setUf(ultima.uf);
    setEndereco(semCep(ultima.endereco));
    setCoords({ lat: ultima.latitude, lng: ultima.longitude });
    setMinha(ultima.minhaLocalidade);
    setEscolhida(true);
    setManual(false);
    setErro("");
  };

  const limparParaNovo = () => {
    // Tela limpa pro próximo cadastro; cidade da busca, dia e hora ficam
    // como padrão pra não digitar tudo de novo.
    setLocalidade("");
    setCidade("");
    setEndereco("");
    setCoords({ lat: null, lng: null });
    setEscolhida(false);
    setManual(false);
    setResultados(null);
    setComboSel(-1);
    setErroBusca("");
    setMinha(false);
    setUnico(false);
    setTituloConvite("");
    setFerias(false);
    setFeriasAte("");
    setTipo("local");
    setObservacao((atual) => sortearVersiculo(atual));
    setErro("");
    setPasso(1);
  };

  const salvar = useMutation({
    mutationFn: async () => {
      const comum = {
        localidade: localidade.trim(),
        cidade: cidade.trim(),
        uf,
        endereco: semCep(endereco),
        latitude: coords.lat,
        longitude: coords.lng,
        hora,
        tipo,
        minhaLocalidade: minha,
        observacao: observacao.trim(),
      };
      if (editandoConvite && ensaio) {
        const r = await api.atualizarEnsaio({ id: ensaio.id, ...comum, data: dataPrevista });
        return { conviteId: r.ensaio.id, recorrente: null as Recorrente | null };
      }
      const payload = {
        ...comum,
        padrao: quando.padrao,
        diaSemana: diaSemanaSel,
        ordemMes: quando.ordemMes,
        unico,
        mesUnico: quando.mesUnico,
        anoUnico: quando.anoUnico,
        titulo: tituloConvite.trim(),
        feriasAte: quando.feriasAte,
      };
      const r =
        editandoCadastro && recorrente
          ? await api.atualizarRecorrente({ id: recorrente.id, ...payload })
          : await api.criarRecorrente(payload);
      return { conviteId: null as number | null, recorrente: r.recorrente };
    },
    onSuccess: (r) => {
      const igrejaUsada: UltimaIgreja = {
        localidade: localidade.trim(),
        cidade: cidade.trim(),
        uf,
        endereco: semCep(endereco),
        latitude: coords.lat,
        longitude: coords.lng,
        minhaLocalidade: minha,
      };
      guardarUltimaIgreja(igrejaUsada);
      setUltima(igrejaUsada);
      invalidar();
      if (r.conviteId != null) {
        onAbrirConvite(r.conviteId);
        return;
      }
      if (editandoCadastro) {
        onVerCadastrados();
        return;
      }
      if (r.recorrente) {
        setSucesso({
          recorrente: r.recorrente,
          resumo: `${localidade.trim()} · ${cidade.trim()}/${uf} — ${descricao}`,
        });
      }
      limparParaNovo();
      window.scrollTo({ top: 0 });
    },
    onError: (e) =>
      setErro(
        e instanceof Error && e.message
          ? e.message
          : "Não consegui salvar. Confira os campos e tente de novo.",
      ),
  });

  const gerarConviteAgora = useMutation({
    mutationFn: (recorrenteId: number) => api.gerarConviteOcorrencia({ recorrenteId }),
    onSuccess: (r) => {
      invalidar();
      onAbrirConvite(r.ensaio.id);
    },
  });

  const avancar = () => {
    if (passo === 1) {
      if (!localidade.trim() || !cidade.trim()) {
        setErro("Escolha a igreja pra continuar (busque pela cidade ou escreva na mão).");
        return;
      }
    }
    if (passo === 2) {
      if (!hora) {
        setErro("Escolha a hora do ensaio.");
        return;
      }
      if (unicoPassou) {
        setErro("Essa data já passou. Escolha outro mês.");
        return;
      }
      if (!unico && ferias && !feriasAte) {
        setErro("Informe até quando são as férias (último dia).");
        return;
      }
    }
    setErro("");
    setPasso((p) => Math.min(3, p + 1));
    window.scrollTo({ top: 0 });
  };

  const enviarForm = (ev: FormEvent) => {
    ev.preventDefault();
    if (passo < 3) {
      avancar();
      return;
    }
    if (!localidade.trim() || !cidade.trim()) {
      setPasso(1);
      setErro("Escolha a igreja pra salvar.");
      return;
    }
    if (unicoPassou) {
      setPasso(2);
      setErro("Essa data já passou. Escolha outro mês.");
      return;
    }
    setErro("");
    salvar.mutate();
  };

  const marcarUnico = (marcado: boolean) => {
    setUnico(marcado);
    if (marcado) {
      // Se o mês/ano atual já passou pra essa ordem/dia, pula pro próximo que serve.
      const candidato = proximaData({
        padrao: "mensal",
        diaSemana: diaSemanaSel,
        ordemMes,
        unico: true,
        mesUnico,
        anoUnico,
      });
      if (candidato < hojeISO()) {
        const padraoMesAno = mesAnoPadraoUnico(ordemMes, diaSemanaSel);
        setMesUnico(padraoMesAno.mes);
        setAnoUnico(padraoMesAno.ano);
      }
    }
  };

  const titulo = editandoConvite
    ? "Editar convite"
    : editandoCadastro
      ? "Editar ensaio"
      : duplicar
        ? "Novo ensaio (cópia)"
        : "Novo ensaio";
  const anoAtual = new Date().getFullYear();
  const anos = [anoAtual, anoAtual + 1, anoAtual + 2].filter(
    (a, i, arr) => arr.indexOf(a) === i,
  );
  if (!anos.includes(anoUnico)) anos.unshift(anoUnico);

  const opcaoBotao = (ativo: boolean) =>
    `rounded-xl border px-4 py-3 font-semibold ${
      ativo
        ? "border-[var(--accent)] bg-[var(--space-surface-alt)]"
        : "border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"
    }`;

  return (
    <div className="mx-auto w-full max-w-2xl">
      <Cabecalho
        titulo={titulo}
        sub={
          editandoConvite
            ? "Ajuste a igreja, o dia ou a hora deste convite."
            : "Cadastre uma vez: o convite você gera depois, quando chegar perto."
        }
      />

      {sucesso && (
        <section
          role="status"
          aria-label="Ensaio cadastrado"
          className="mb-6 rounded-2xl border border-green-700/40 bg-green-50 px-5 py-5 text-center dark:bg-green-950/40"
        >
          <p aria-hidden="true" className="text-4xl">✅</p>
          <h2 className="font-folder mt-1 text-2xl font-bold">Ensaio cadastrado!</h2>
          <p className="mt-1 text-sm text-[var(--dim)]">{sucesso.resumo}</p>
          <p className="mt-2 text-sm">
            A tela já limpou: é só cadastrar o próximo, se tiver.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button type="button" className={btnPrimario} onClick={onVerCadastrados}>
              Ver cadastrados
            </button>
            <button
              type="button"
              className={btnSecundario}
              disabled={gerarConviteAgora.isPending}
              onClick={() => gerarConviteAgora.mutate(sucesso.recorrente.id)}
            >
              {gerarConviteAgora.isPending ? "Gerando…" : "Gerar convite agora"}
            </button>
            <button type="button" className={btnSecundario} onClick={() => setSucesso(null)}>
              Cadastrar outro
            </button>
          </div>
          {gerarConviteAgora.isError && (
            <p role="alert" className="mt-3 text-sm font-medium text-red-800 dark:text-red-300">
              Não consegui gerar o convite agora. Ele está na lista de ensaios.
            </p>
          )}
        </section>
      )}

      <ol aria-label="Passos do cadastro" className="mb-5 flex gap-2">
        {["Onde?", "Quando?", "Conferir"].map((nome, i) => (
          <li
            key={nome}
            aria-current={passo === i + 1 ? "step" : undefined}
            className={`flex-1 rounded-full px-3 py-1.5 text-center text-xs font-semibold ${
              passo === i + 1
                ? "bg-[var(--accent)] text-[var(--on-accent)]"
                : passo > i + 1
                  ? "bg-[var(--space-surface-alt)]"
                  : "bg-[var(--space-surface-alt)] text-[var(--dim)]"
            }`}
          >
            {i + 1}. {nome}
          </li>
        ))}
      </ol>

      <form onSubmit={enviarForm} className="grid gap-5">
        {passo === 1 && (
          <section aria-label="Onde é o ensaio" className="grid gap-3">
            <h2 className="font-folder text-xl font-bold">Onde é o ensaio?</h2>
            {ultima && !escolhida && !manual && (
              <button
                type="button"
                className="rounded-xl border border-[var(--accent)] bg-[var(--space-surface-alt)] px-4 py-3 text-left"
                onClick={usarUltima}
              >
                <span className="block text-xs font-semibold text-[var(--dim)]">
                  Usar a última igreja de novo
                </span>
                <span className="font-folder block text-lg font-bold">
                  {ultima.localidade} · {ultima.cidade}/{ultima.uf}
                </span>
              </button>
            )}
            <div className="grid grid-cols-[1fr_96px] gap-2">
              <div>
                <label htmlFor="cidade-busca" className={rotulo}>Cidade da igreja</label>
                <input
                  {...FIELDS.buscarLocalidades.cidade}
                  required={false}
                  id="cidade-busca"
                  className={inputCls}
                  value={cidadeBusca}
                  onChange={(e) => setCidadeBusca(e.target.value)}
                  placeholder="Ex.: Itápolis"
                  autoComplete="off"
                />
              </div>
              <div>
                <label htmlFor="uf-busca" className={rotulo}>UF</label>
                <select
                  id="uf-busca"
                  className={inputCls}
                  value={ufBusca || "SP"}
                  onChange={(e) => setUfBusca(e.target.value)}
                >
                  {UFS.map((u) => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </select>
              </div>
            </div>
            <button
              type="button"
              className={btnSecundario}
              disabled={buscar.isPending || cidadeBusca.trim().length < 2}
              onClick={() => buscar.mutate()}
            >
              {buscar.isPending ? "Buscando…" : "🔎 Buscar igrejas dessa cidade"}
            </button>
            {erroBusca && (
              <p role="alert" className="rounded-xl bg-[var(--space-surface-alt)] px-4 py-3 text-sm">
                {erroBusca}
              </p>
            )}
            {resultados && resultados.length > 0 && (
              <div>
                <label htmlFor="combo-igreja" className={rotulo}>
                  Escolha a igreja ({resultados.length}{" "}
                  {resultados.length === 1 ? "encontrada" : "encontradas"})
                </label>
                <select
                  id="combo-igreja"
                  aria-label="Escolha a igreja"
                  className={inputCls}
                  value={comboSel}
                  onChange={(e) => {
                    const indice = Number(e.target.value);
                    const loc = resultados[indice];
                    if (loc) escolher(loc, indice);
                  }}
                >
                  <option value={-1}>Toque pra escolher…</option>
                  {resultados.map((loc, i) => (
                    <option key={`${loc.nome}-${loc.endereco}`} value={i}>
                      {loc.nome} — {semCep(loc.endereco)}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <p className="text-xs text-[var(--dim)]">
              Igrejas da base pública do relatório CCB (
              <a
                className="underline"
                href="https://bibliaccb.com.br/relatorio-ccb"
                target="_blank"
                rel="noreferrer"
              >
                bibliaccb.com.br/relatorio-ccb
              </a>
              ), já embutida no site. Confira o endereço antes de enviar —
              em caso de dúvida, vale o{" "}
              <a
                className="underline"
                href="https://congregacaocristanobrasil.org.br/relatorio"
                target="_blank"
                rel="noreferrer"
              >
                Relatório Digital oficial da CCB
              </a>
              .
            </p>

            {escolhida && !manual && (
              <div className="rounded-2xl border border-[var(--accent)] bg-[var(--space-surface-alt)] px-4 py-3">
                <p className="font-folder text-lg font-bold">
                  {localidade} · {cidade}/{uf}
                </p>
                {endereco && <p className="text-sm text-[var(--dim)]">{semCep(endereco)}</p>}
                <button
                  type="button"
                  className="mt-1 text-sm font-semibold text-[var(--accent)]"
                  onClick={() => setManual(true)}
                >
                  Ajustar na mão
                </button>
              </div>
            )}

            {manual && (
              <div className="grid gap-3">
                <div>
                  <label htmlFor="localidade" className={rotulo}>Igreja (comum)</label>
                  <input
                    {...FIELDS.criarRecorrente.localidade}
                    id="localidade"
                    className={inputCls}
                    value={localidade}
                    onChange={(e) => {
                      setLocalidade(e.target.value);
                      setEscolhida(e.target.value.trim() !== "");
                    }}
                    placeholder="Ex.: Central, Vila Santos…"
                  />
                </div>
                <div className="grid grid-cols-[1fr_96px] gap-2">
                  <div>
                    <label htmlFor="cidade" className={rotulo}>Cidade</label>
                    <input
                      {...FIELDS.criarRecorrente.cidade}
                      id="cidade"
                      aria-label="Cidade da igreja"
                      className={inputCls}
                      value={cidade}
                      onChange={(e) => setCidade(e.target.value)}
                    />
                  </div>
                  <div>
                    <label htmlFor="uf" className={rotulo}>UF</label>
                    <select id="uf" className={inputCls} value={uf} onChange={(e) => setUf(e.target.value)}>
                      {UFS.map((u) => (
                        <option key={u} value={u}>{u}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label htmlFor="endereco" className={rotulo}>Endereço</label>
                  <input
                    {...FIELDS.criarRecorrente.endereco}
                    id="endereco"
                    className={inputCls}
                    value={endereco}
                    onChange={(e) => setEndereco(e.target.value)}
                    placeholder="Rua, número, bairro"
                  />
                </div>
              </div>
            )}

            {!manual && !escolhida && (
              <button
                type="button"
                className="justify-self-start text-sm font-semibold text-[var(--accent)]"
                onClick={() => {
                  setManual(true);
                  setCidade(cidadeBusca.trim());
                  setUf(ufBusca || "SP");
                }}
              >
                Não achou? Escrever a igreja na mão
              </button>
            )}

            {(escolhida || manual) && (
              <label className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
                <input
                  type="checkbox"
                  className="h-5 w-5 accent-[#b8862b]"
                  aria-label="É a minha localidade"
                  checked={minha}
                  onChange={(e) => setMinha(e.target.checked)}
                />
                <span className="text-sm">
                  <strong>É a minha localidade</strong>
                  <span className="block text-[var(--dim)]">
                    Ensaio aqui gera lembrete 1 dia antes pra você.
                  </span>
                </span>
              </label>
            )}
          </section>
        )}

        {passo === 2 && (
          <section aria-label="Quando é o ensaio" className="grid gap-4">
            <h2 className="font-folder text-xl font-bold">Quando é o ensaio?</h2>
            {!editandoConvite && !unico && (
              <div>
                <span className={rotulo}>Ele se repete?</span>
                <div className="grid grid-cols-2 gap-2" role="group" aria-label="Com que frequência o ensaio se repete">
                  {(
                    [
                      { valor: "semanal", rotulo: "Toda semana" },
                      { valor: "mensal", rotulo: "Uma vez por mês" },
                    ] as const
                  ).map((op) => (
                    <button
                      key={op.valor}
                      type="button"
                      aria-pressed={padrao === op.valor}
                      onClick={() => setPadrao(op.valor)}
                      className={opcaoBotao(padrao === op.valor)}
                    >
                      {op.rotulo}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {!editandoConvite && (
              <label className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
                <input
                  type="checkbox"
                  className="h-5 w-5 accent-[#b8862b]"
                  aria-label="É único, acontece uma vez só"
                  checked={unico}
                  onChange={(e) => marcarUnico(e.target.checked)}
                />
                <span className="text-sm">
                  <strong>É único</strong>
                  <span className="block text-[var(--dim)]">
                    Acontece uma vez só e não repete. Ex.: último domingo de dezembro.
                  </span>
                </span>
              </label>
            )}
            {editandoConvite && (
              <p className="rounded-xl bg-[var(--space-surface-alt)] px-4 py-3 text-sm">
                Este convite é de um ensaio único. Ajuste o dia abaixo se precisar.
              </p>
            )}

            {(unico || padrao === "mensal") && (
              <div>
                <span className={rotulo}>Qual {DIAS_SEMANA[diaSemanaSel]} do mês?</span>
                <div className="flex flex-wrap gap-2" role="group" aria-label="Ordem no mês">
                  {ORDENS.map((o) => (
                    <button
                      key={o.valor}
                      type="button"
                      aria-pressed={ordemMes === o.valor}
                      aria-label={`${rotuloOrdem(o.valor, diaSemanaSel)} do mês`}
                      onClick={() => setOrdemMes(o.valor)}
                      className={`${opcaoBotao(ordemMes === o.valor)} px-4 py-2.5`}
                    >
                      {rotuloOrdem(o.valor, diaSemanaSel)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <span className={rotulo}>Dia da semana</span>
              <div className="grid grid-cols-7 gap-1.5" role="group" aria-label="Dia da semana">
                {DIAS_CURTOS.map((dia, i) => (
                  <button
                    key={dia}
                    type="button"
                    aria-pressed={diaSemanaSel === i}
                    aria-label={DIAS_SEMANA[i]}
                    onClick={() => setDiaSemanaSel(i)}
                    className={`rounded-xl border px-1 py-2.5 text-sm font-semibold ${
                      diaSemanaSel === i
                        ? "border-[var(--accent)] bg-[var(--space-surface-alt)]"
                        : "border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"
                    }`}
                  >
                    {dia}
                  </button>
                ))}
              </div>
            </div>

            {unico && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="mes-unico" className={rotulo}>Mês</label>
                  <select
                    id="mes-unico"
                    aria-label="Mês do ensaio único"
                    className={`${inputCls} capitalize`}
                    value={mesUnico}
                    onChange={(e) => setMesUnico(Number(e.target.value))}
                  >
                    {MESES.map((mes, i) => (
                      <option key={mes} value={i + 1}>
                        {mes.charAt(0).toUpperCase() + mes.slice(1)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="ano-unico" className={rotulo}>Ano</label>
                  <select
                    id="ano-unico"
                    aria-label="Ano do ensaio único"
                    className={inputCls}
                    value={anoUnico}
                    onChange={(e) => setAnoUnico(Number(e.target.value))}
                  >
                    {anos.map((a) => (
                      <option key={a} value={a}>{a}</option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div>
              <label htmlFor="hora" className={rotulo}>Hora</label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  id="hora"
                  aria-label="Hora do ensaio"
                  type="time"
                  className={`${inputCls} w-36`}
                  value={hora}
                  onChange={(e) => setHora(e.target.value)}
                />
                {HORAS_RAPIDAS.map((h) => (
                  <button
                    key={h}
                    type="button"
                    aria-pressed={hora === h}
                    aria-label={`Hora ${h}`}
                    onClick={() => setHora(h)}
                    className={`rounded-full border px-3 py-2 text-sm font-semibold ${
                      hora === h
                        ? "border-[var(--accent)] bg-[var(--space-surface-alt)]"
                        : "border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"
                    }`}
                  >
                    {h}
                  </button>
                ))}
              </div>
            </div>

            {!editandoConvite && !unico && (
              <div className="grid gap-2">
                <label className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
                  <input
                    type="checkbox"
                    className="h-5 w-5 accent-[#b8862b]"
                    aria-label="Está em férias"
                    checked={ferias}
                    onChange={(e) => setFerias(e.target.checked)}
                  />
                  <span className="text-sm">
                    <strong>Está em férias</strong>
                    <span className="block text-[var(--dim)]">
                      Nas férias o ensaio não acontece e não gera convite.
                    </span>
                  </span>
                </label>
                {ferias && (
                  <div>
                    <label htmlFor="ferias-ate" className={rotulo}>
                      Férias até (último dia)
                    </label>
                    <input
                      id="ferias-ate"
                      aria-label="Férias até"
                      type="date"
                      className={`${inputCls} w-48`}
                      value={feriasAte}
                      min={hojeISO()}
                      onChange={(e) => setFeriasAte(e.target.value)}
                    />
                    <p className="mt-1 text-xs text-[var(--dim)]">
                      Depois dessa data ele volta sozinho, na próxima data do cadastro.
                    </p>
                  </div>
                )}
              </div>
            )}

            <p
              className={`rounded-xl px-4 py-3 text-sm ${
                unicoPassou
                  ? "bg-red-50 font-medium text-red-900"
                  : "bg-[var(--space-surface-alt)]"
              }`}
              role={unicoPassou ? "alert" : undefined}
            >
              {unicoPassou ? (
                <>
                  ⚠️ {diaSemana(dataPrevista)}, {dataCurta(dataPrevista)} já passou.
                  Escolha outro mês.
                </>
              ) : (
                <>
                  {!unico && ferias && feriasAte && feriasAte >= hojeISO()
                    ? `🏖️ Em férias até ${dataCurta(feriasAte)}. Volta: `
                    : unico
                      ? "Vai ser: "
                      : "Próxima vez: "}
                  <strong>
                    {diaSemana(dataPrevista)}, {dataCurta(dataPrevista)} às {hora}
                  </strong>
                  {quandoChip(dataPrevista) ? ` (${quandoChip(dataPrevista)})` : ""}
                </>
              )}
            </p>
          </section>
        )}

        {passo === 3 && (
          <section aria-label="Conferir e salvar" className="grid gap-4">
            <h2 className="font-folder text-xl font-bold">Confira se está certo</h2>
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-5 py-4">
              <p className="font-folder text-2xl font-bold leading-tight">
                {localidade} · {cidade}/{uf}
              </p>
              {endereco && <p className="mt-0.5 text-sm text-[var(--dim)]">{semCep(endereco)}</p>}
              <p className="mt-3 text-base">
                🗓️ <strong>{descricao}</strong>
              </p>
              <p className="mt-1 text-sm text-[var(--dim)]">
                {unico ? "Data" : "Próxima vez"}: {diaSemana(dataPrevista)},{" "}
                {dataLonga(dataPrevista)} às {hora}
                {quandoChip(dataPrevista) ? ` (${quandoChip(dataPrevista)})` : ""}
              </p>
              {minha && (
                <p className="mt-1 text-sm text-[var(--dim)]">
                  🔔 É a sua localidade: lembrete 1 dia antes.
                </p>
              )}
              {!unico && ferias && feriasAte && (
                <p className="mt-1 text-sm text-[var(--dim)]">
                  🏖️ Em férias até {dataCurta(feriasAte)}: até lá não gera convite.
                </p>
              )}
            </div>
            {!editandoConvite && (
              <div>
                <label htmlFor="titulo-convite" className={rotulo}>
                  Título no convite
                </label>
                <input
                  {...FIELDS.criarRecorrente.titulo}
                  id="titulo-convite"
                  className={inputCls}
                  value={tituloConvite}
                  onChange={(e) => setTituloConvite(e.target.value)}
                  placeholder={
                    tipo === "regional" ? "Ensaio Musical Regional" : "Ensaio Musical"
                  }
                />
                <p className="mt-1 text-xs text-[var(--dim)]">
                  Em branco usa o padrão. Ex.: “Ensaio GEM”, “Ensaio de Cordas”.
                </p>
              </div>
            )}
            <div>
              <span className={rotulo}>Tipo de ensaio</span>
              <div className="grid grid-cols-2 gap-2" role="group" aria-label="Tipo de ensaio">
                {(["local", "regional"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={tipo === t}
                    onClick={() => setTipo(t)}
                    className={opcaoBotao(tipo === t)}
                  >
                    {t === "local" ? "Local" : "Regional"}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="observacao" className={rotulo}>
                  Descrição do convite (versículo)
                </label>
                <button
                  type="button"
                  className="mb-1 shrink-0 rounded-lg px-2 py-1 text-sm font-semibold text-[var(--accent)]"
                  onClick={() => setObservacao((atual) => sortearVersiculo(atual))}
                >
                  🔀 Trocar versículo
                </button>
              </div>
              <textarea
                {...FIELDS.criarRecorrente.observacao}
                id="observacao"
                className={inputCls}
                rows={3}
                value={observacao}
                onChange={(e) => setObservacao(e.target.value)}
                placeholder="Versículo ou recado que aparece no convite"
              />
              <p className="mt-1 text-xs text-[var(--dim)]">
                Já vem com um versículo sobre louvar ao Senhor. Troque o versículo
                ou escreva o texto do seu jeito — aparece no convite e na mensagem.
              </p>
            </div>
          </section>
        )}

        {erro && (
          <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-900">
            {erro}
          </p>
        )}

        <div className="flex gap-2">
          {passo > 1 ? (
            <button
              type="button"
              className={btnSecundario}
              onClick={() => {
                setErro("");
                setPasso((p) => p - 1);
              }}
            >
              ← Voltar
            </button>
          ) : (
            <button type="button" className={btnSecundario} onClick={onVoltar}>
              Voltar
            </button>
          )}
          {passo < 3 ? (
            <button type="submit" className={`${btnPrimario} flex-1`}>
              Continuar →
            </button>
          ) : (
            <button type="submit" className={`${btnPrimario} flex-1`} disabled={salvar.isPending}>
              {salvar.isPending
                ? "Salvando…"
                : editandoConvite || editandoCadastro
                  ? "Salvar alterações"
                  : "✓ Cadastrar ensaio"}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

function Folder({ ensaio, ilustracoes }: { ensaio: Ensaio; ilustracoes: Ilustracao[] }) {
  const textos = textosConvite(ensaio);
  const endereco = semCep(ensaio.endereco);
  return (
    <figure
      aria-label={`Convite do ensaio em ${ensaio.localidade}`}
      className="relative mx-auto aspect-[9/16] w-full max-w-sm overflow-hidden rounded-3xl shadow-xl"
    >
      <img
        src={fundoSrc(ensaio, ilustracoes)}
        alt={ensaio.fundoProprio ? "Imagem escolhida do aparelho como fundo do convite" : ILUSTRACAO_ALT}
        className="absolute inset-0 h-full w-full object-cover"
      />
      {ensaio.fundoProprio && <div className="absolute inset-0 bg-black/35" />}
      <div className="absolute inset-x-0 top-0 bg-gradient-to-b from-black/45 to-transparent px-6 pb-14 pt-7 text-center text-white">
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-amber-200">
          Congregação Cristã no Brasil
        </p>
        {textos.titulo && (
          <p className="font-folder mt-2 text-4xl font-bold leading-tight drop-shadow">
            {textos.titulo}
          </p>
        )}
      </div>
      <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/60 to-transparent px-6 pb-7 pt-24 text-center text-white">
        {textos.localidade && (
          <p className="font-folder text-3xl font-bold leading-tight">
            {textos.localidade}
          </p>
        )}
        <p className="mt-1 text-base text-white/90">
          {ensaio.cidade}/{ensaio.uf}
        </p>
        {endereco && (
          <p className="mx-auto mt-2 max-w-[300px] text-sm leading-snug text-white/80">
            {endereco}
          </p>
        )}
        <div className="mx-auto my-4 h-px w-24 bg-amber-300/80" />
        {textos.dataHora != null ? (
          textos.dataHora && (
            <p className="font-folder text-2xl font-bold leading-snug">{textos.dataHora}</p>
          )
        ) : (
          <>
            <p className="font-folder text-2xl font-bold">
              {diaSemana(ensaio.data)}, {dataLonga(ensaio.data)}
            </p>
            <p className="mt-1 text-xl font-semibold text-amber-200">às {ensaio.hora}</p>
          </>
        )}
        {ensaio.observacao && (
          <p className="mx-auto mt-3 max-w-[320px] text-sm italic leading-snug text-white/85">
            {ensaio.observacao}
          </p>
        )}
        {textos.rodape && <p className="mt-4 text-sm text-white/85">{textos.rodape}</p>}
      </figcaption>
    </figure>
  );
}

/** Quebra um texto em linhas que cabem na largura, com a fonte atual do canvas. */
function quebrarLinhas(
  ctx: CanvasRenderingContext2D,
  texto: string,
  larguraMax: number,
): string[] {
  const linhas: string[] = [];
  let linha = "";
  for (const palavra of texto.split(/\s+/).filter(Boolean)) {
    const tentativa = linha ? `${linha} ${palavra}` : palavra;
    if (ctx.measureText(tentativa).width > larguraMax && linha) {
      linhas.push(linha);
      linha = palavra;
    } else {
      linha = tentativa;
    }
  }
  if (linha) linhas.push(linha);
  return linhas;
}

/**
 * Carrega o fundo sem sujar o canvas: ilustração gerada vem de URL do
 * servidor (outra origem) e, desenhada direto, o canvas fica "tainted" e
 * toBlob lança SecurityError — era um dos motivos do compartilhar falhar.
 * Buscando os bytes e desenhando de um objectURL local, o canvas fica limpo.
 */
async function carregarFundo(fundo: string): Promise<{ img: HTMLImageElement; liberar: () => void }> {
  try {
    const res = await fetch(fundo);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const urlLocal = URL.createObjectURL(await res.blob());
    const img = new Image();
    img.src = urlLocal;
    await img.decode();
    return { img, liberar: () => URL.revokeObjectURL(urlLocal) };
  } catch {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = fundo;
    await img.decode();
    return { img, liberar: () => undefined };
  }
}

/** Desenha o convite em 1080×1920 (formato status) e devolve o arquivo. */
async function gerarArquivoFolder(
  ensaio: Ensaio,
  fundo: string,
  formato: "png" | "jpeg" = "png",
): Promise<File> {
  const W = 1080;
  const H = 1920;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  const { img, liberar } = await carregarFundo(fundo);
  const escala = Math.max(W / img.naturalWidth, H / img.naturalHeight);
  const w = img.naturalWidth * escala;
  const h = img.naturalHeight * escala;
  ctx.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
  // Fundo do aparelho pode ser claro: escurece pra o texto ficar legível.
  if (ensaio.fundoProprio) {
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.fillRect(0, 0, W, H);
  }

  const textos = textosConvite(ensaio);
  const endereco = semCep(ensaio.endereco);

  const topo = ctx.createLinearGradient(0, 0, 0, 560);
  topo.addColorStop(0, "rgba(0,0,0,0.5)");
  topo.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = topo;
  ctx.fillRect(0, 0, W, 560);
  const base = ctx.createLinearGradient(0, H - 1180, 0, H);
  base.addColorStop(0, "rgba(0,0,0,0)");
  base.addColorStop(0.4, "rgba(0,0,0,0.62)");
  base.addColorStop(1, "rgba(0,0,0,0.88)");
  ctx.fillStyle = base;
  ctx.fillRect(0, H - 1180, W, 1180);

  ctx.textAlign = "center";
  ctx.fillStyle = "#fde68a";
  ctx.font = "600 34px system-ui, sans-serif";
  ctx.fillText("C O N G R E G A Ç Ã O   C R I S T Ã   N O   B R A S I L", W / 2, 110);
  if (textos.titulo) {
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 96px Georgia, serif";
    let yTitulo = 230;
    for (const linha of quebrarLinhas(ctx, textos.titulo, W - 160)) {
      ctx.fillText(linha, W / 2, yTitulo);
      yTitulo += 112;
    }
  }

  // Bloco de baixo medido antes de desenhar: o versículo pode ter 2–3 linhas
  // e não pode sair do folder nem atropelar o rodapé.
  type Bloco = {
    linhas: string[];
    fonte: string;
    cor: string;
    alturaLinha: number;
    antes: number;
  };
  const blocos: Bloco[] = [];
  const bloco = (
    texto: string,
    fonte: string,
    cor: string,
    alturaLinha: number,
    antes: number,
    larguraMax = W - 180,
  ) => {
    if (!texto) return;
    ctx.font = fonte;
    blocos.push({
      linhas: quebrarLinhas(ctx, texto, larguraMax),
      fonte,
      cor,
      alturaLinha,
      antes,
    });
  };
  bloco(textos.localidade, "bold 92px Georgia, serif", "#ffffff", 104, 0);
  bloco(
    `${ensaio.cidade}/${ensaio.uf}`,
    "48px system-ui, sans-serif",
    "rgba(255,255,255,0.92)",
    60,
    14,
  );
  bloco(endereco, "38px system-ui, sans-serif", "rgba(255,255,255,0.82)", 50, 16);
  if (textos.dataHora != null) {
    bloco(textos.dataHora, "bold 60px Georgia, serif", "#ffffff", 74, 64);
  } else {
    bloco(
      `${diaSemana(ensaio.data)}, ${dataLonga(ensaio.data)}`,
      "bold 62px Georgia, serif",
      "#ffffff",
      74,
      64,
    );
    bloco(`às ${ensaio.hora}`, "600 58px system-ui, sans-serif", "#fde68a", 72, 8);
  }
  bloco(
    ensaio.observacao,
    "italic 40px Georgia, serif",
    "rgba(255,255,255,0.88)",
    54,
    30,
    W - 220,
  );

  const alturaBlocos = blocos.reduce(
    (total, b) => total + b.antes + b.linhas.length * b.alturaLinha,
    0,
  );
  let y = H - 150 - alturaBlocos;
  let divisorY: number | null = null;
  blocos.forEach((b, indice) => {
    y += b.antes;
    // Divisor dourado antes da data/hora (o bloco com respiro maior).
    if (indice > 0 && b.antes >= 64) divisorY = y - 34;
    ctx.font = b.fonte;
    ctx.fillStyle = b.cor;
    for (const linha of b.linhas) {
      y += b.alturaLinha;
      ctx.fillText(linha, W / 2, y - Math.round(b.alturaLinha * 0.22));
    }
  });
  if (divisorY != null) {
    ctx.fillStyle = "rgba(252,211,77,0.9)";
    ctx.fillRect(W / 2 - 90, divisorY, 180, 3);
  }
  if (textos.rodape) {
    ctx.font = "40px system-ui, sans-serif";
    ctx.fillStyle = "rgba(255,255,255,0.88)";
    ctx.fillText(textos.rodape, W / 2, H - 70);
  }

  liberar();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, `image/${formato}`, formato === "jpeg" ? 0.92 : undefined),
  );
  if (!blob) throw new Error("blob");
  return new File(
    [blob],
    `convite-ensaio-${ensaio.data}.${formato === "jpeg" ? "jpg" : "png"}`,
    { type: `image/${formato}` },
  );
}

/** Baixa um arquivo já gerado no aparelho (síncrono, dentro do toque). */
function baixarArquivo(arquivo: File): void {
  const url = URL.createObjectURL(arquivo);
  const a = document.createElement("a");
  a.href = url;
  a.download = arquivo.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/**
 * Copia o texto do convite. O WhatsApp costuma descartar o texto que vai
 * junto da imagem na folha de compartilhamento, então o texto vai copiado
 * pra pessoa colar na legenda — assim imagem + texto chegam juntos no grupo.
 */
async function copiarTexto(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    try {
      const area = document.createElement("textarea");
      area.value = texto;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand("copy");
      area.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

function ehCancelamento(e: unknown): boolean {
  return e instanceof DOMException && e.name === "AbortError";
}

function podeCompartilharArquivo(arquivo: File, texto?: string): boolean {
  try {
    return Boolean(
      "share" in navigator &&
        navigator.canShare?.(
          texto ? { files: [arquivo], text: texto } : { files: [arquivo] },
        ),
    );
  } catch {
    return false;
  }
}

/** Computador (mouse/teclado): o caminho do WhatsApp é o WhatsApp Web. */
function ehComputador(): boolean {
  return (
    window.matchMedia?.("(pointer: fine)").matches === true &&
    !/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
  );
}

/**
 * Copia só a imagem pra área de transferência (computador): o texto vai
 * pelo link do WhatsApp já como mensagem escrita, então a área de
 * transferência fica só pra imagem colar na conversa depois (Ctrl+V).
 */
async function copiarImagem(png: File, texto?: string): Promise<boolean> {
  if (typeof ClipboardItem === "undefined" || !navigator.clipboard?.write) {
    return false;
  }
  const tentar = async (): Promise<boolean> => {
    try {
      // ClipboardItem com Promise<Blob>: preserva a ativação do clique no
      // Chrome mesmo se algo assíncrono entrar no caminho. O PNG já vem
      // pré-gerado, então a promessa resolve na hora.
      // Imagem + legenda no MESMO item: no WhatsApp, Ctrl+V cola a imagem
      // e, no campo da legenda, Ctrl+V de novo cola o texto — uma
      // mensagem só, PNG em cima e texto embaixo.
      const item: Record<string, Promise<Blob>> = {
        "image/png": Promise.resolve(png),
      };
      if (texto) item["text/plain"] = Promise.resolve(new Blob([texto], { type: "text/plain" }));
      try {
        await navigator.clipboard.write([new ClipboardItem(item)]);
      } catch {
        // Navegador que não aceita os dois juntos: só a imagem.
        await navigator.clipboard.write([
          new ClipboardItem({ "image/png": Promise.resolve(png) }),
        ]);
      }
      return true;
    } catch {
      return false;
    }
  };
  // Alguns navegadores/shells deixam a cópia pendurada sem responder:
  // passado o limite, avisa em vez de ficar mudo (sem baixar nada sozinho).
  return Promise.race([
    tentar(),
    new Promise<boolean>((resolve) => window.setTimeout(() => resolve(false), 5000)),
  ]);
}

/**
 * Enviar o convite pro WhatsApp com imagem + texto: no celular, folha de
 * compartilhamento do aparelho (escolhe WhatsApp → grupo/status); no
 * computador, abre o WhatsApp pelo link oficial de compartilhamento
 * (api.whatsapp.com/send?text=…), que já leva a mensagem escrita — é só
 * escolher o grupo e apertar Enter — e copia a imagem pra colar na
 * conversa em seguida (Ctrl+V), porque link do WhatsApp não anexa imagem.
 * Não baixa nada sozinho: Baixar PNG e copiar texto são a reserva manual.
 * Nada sai sem a pessoa tocar e escolher pra onde vai.
 */
function BotoesCompartilhar({
  ensaio,
  ilustracoes,
  mostrarInstrucaoStatus = true,
}: {
  ensaio: Ensaio;
  ilustracoes: Ilustracao[];
  mostrarInstrucaoStatus?: boolean;
}) {
  const [aviso, setAviso] = useState("");
  const [copiado, setCopiado] = useState(false);
  const [compartilhando, setCompartilhando] = useState(false);
  const [linkWhats, setLinkWhats] = useState("");
  const [imagemCopiada, setImagemCopiada] = useState(false);
  const [copiandoImagem, setCopiandoImagem] = useState(false);
  const fundo = fundoSrc(ensaio, ilustracoes);
  // A imagem é gerada ANTES do toque e fica pronta na mão: gerar depois do
  // toque (baixar fundo + desenhar 1080×1920) demorava e o aparelho negava
  // o compartilhamento por não estar mais "no gesto" da pessoa.
  const chave = JSON.stringify([
    { ...ensaio, fundoProprio: ensaio.fundoProprio ? ensaio.fundoProprio.length : null },
    fundo.startsWith("data:") ? fundo.length : fundo,
  ]);
  const prontosRef = useRef<{ chave: string; jpg: File | null; png: File | null }>({
    chave: "",
    jpg: null,
    png: null,
  });
  const [preparando, setPreparando] = useState(true);
  // Prévia selecionável do PNG pronto: dá pra arrastar pra conversa do
  // WhatsApp Web, clicar com botão direito → copiar imagem, ou no celular
  // segurar pra salvar — reserva quando compartilhar/copiar não vai.
  const [previaUrl, setPreviaUrl] = useState("");
  useEffect(() => {
    let cancelado = false;
    setPreparando(true);
    setImagemCopiada(false);
    setPreviaUrl("");
    prontosRef.current = { chave, jpg: null, png: null };
    (async () => {
      try {
        // PNG primeiro: é o que cola no WhatsApp Web (área de transferência
        // só aceita PNG), o que baixa e o que vai na folha do celular.
        const png = await gerarArquivoFolder(ensaio, fundo, "png");
        if (cancelado) return;
        prontosRef.current.png = png;
        setPreviaUrl(URL.createObjectURL(png));
        setPreparando(false);
        const jpg = await gerarArquivoFolder(ensaio, fundo, "jpeg");
        if (!cancelado) prontosRef.current.jpg = jpg;
      } catch {
        if (!cancelado) setPreparando(false);
      }
    })();
    return () => {
      cancelado = true;
    };
    // ensaio/fundo resumidos na chave: regenera só quando o convite muda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);

  useEffect(() => {
    return () => {
      if (previaUrl) URL.revokeObjectURL(previaUrl);
    };
  }, [previaUrl]);

  /** Celular sem folha de compartilhamento: baixa a imagem e copia o texto. */
  const baixarECopiar = (arquivo: File, texto: string) => {
    baixarArquivo(arquivo);
    void copiarTexto(texto).then((ok) => {
      setCopiado(ok);
      setAviso(
        ok
          ? "Este aparelho não abre a folha de compartilhamento, então baixei a imagem e copiei o texto: anexe a imagem no grupo e cole o texto na legenda."
          : "Este aparelho não abre a folha de compartilhamento, então baixei a imagem. Anexe no grupo e toque em Copiar texto pra legenda.",
      );
    });
  };

  /**
   * Computador: abre o WhatsApp já com a mensagem escrita (link oficial
   * de compartilhamento, sem número: o WhatsApp pergunta a conversa) e
   * copia a imagem pra colar na conversa depois de enviar a mensagem.
   * Nunca baixa a imagem sozinho — baixar é só no botão Baixar PNG.
   */
  /**
   * Computador, passo 1: copiar SÓ a imagem, sem navegar. Abrir aba antes
   * tirava o foco desta página e o Chrome negava a cópia (texto ia, PNG
   * não). Aqui a página fica em foco o tempo todo.
   */
  const copiarImagemConvite = () => {
    const png = prontosRef.current.chave === chave ? prontosRef.current.png : null;
    if (!png) {
      setAviso(preparando ? "Preparando a imagem… toque de novo em instantes." : "Não consegui gerar a imagem. Toque em Baixar PNG.");
      return;
    }
    setCopiandoImagem(true);
    void copiarImagem(png, textoConvite(ensaio)).then((copiou) => {
      setCopiandoImagem(false);
      setImagemCopiada(copiou);
      if (copiou) {
        setAviso("Imagem + legenda copiadas ✓ Passo 2: abra o WhatsApp, escolha o grupo, Ctrl+V cola a imagem e, no campo da legenda, Ctrl+V de novo cola o texto. Aí é só enviar — uma mensagem só.");
      } else {
        baixarArquivo(png);
        setImagemCopiada(true); // libera passo 2: PNG baixado pra anexar
        setAviso("Este navegador não deixou copiar, então baixei o PNG. Passo 2: abra o WhatsApp, anexe o PNG baixado (clipe → Fotos e vídeos) e cole o texto na legenda — botão Copiar texto da legenda aqui embaixo.");
      }
    });
  };

  /** Computador, passo 2: só abre o WhatsApp com o texto, nada mais. */
  const abrirWhatsComputador = () => {
    // Sem texto na URL de propósito: texto pelo link vira mensagem
    // separada. O alvo é uma mensagem só — imagem com legenda.
    const url = "https://web.whatsapp.com/";
    const janela = window.open(url, "_blank");
    if (!janela) setLinkWhats(url);
    setAviso("No grupo: Ctrl+V cola a imagem, no campo da legenda Ctrl+V de novo cola o texto, e envia. Se a legenda não vier, volte e toque em Copiar texto da legenda.");
  };

  const compartilhar = () => {
    const texto = textoConvite(ensaio);
    const prontos = prontosRef.current.chave === chave ? prontosRef.current : null;
    const arquivo = prontos?.png ?? prontos?.jpg ?? null;
    // No computador abre o WhatsApp com a mensagem já escrita (imagem
    // copiada pra colar depois), mesmo se a imagem ainda estiver
    // preparando. A folha de compartilhamento é o caminho do celular.
    if (ehComputador()) {
      copiarImagemConvite();
      return;
    }
    if (!arquivo) {
      setAviso(
        preparando
          ? "Preparando a imagem… toque de novo em instantes."
          : "Não consegui gerar a imagem do convite. Tente Baixar PNG ou troque a ilustração.",
      );
      return;
    }
    if (!podeCompartilharArquivo(arquivo, texto) && !podeCompartilharArquivo(arquivo)) {
      baixarECopiar(arquivo, texto);
      return;
    }
    // Copia já no toque (sem esperar): se o WhatsApp descartar o texto da
    // folha, ele está na área de transferência pra colar na legenda.
    void copiarTexto(texto).then(setCopiado);
    setCompartilhando(true);
    navigator
      .share({ files: [arquivo], text: texto, title: "Convite de ensaio" })
      .then(() =>
        setAviso(
          "Escolha o grupo dos músicos ou “Meu status”. Se o WhatsApp abrir só a imagem, cole o texto na legenda — já deixei copiado.",
        ),
      )
      .catch(async (e: unknown) => {
        if (ehCancelamento(e)) {
          setAviso("Compartilhamento cancelado. O texto ficou copiado, se precisar.");
          return;
        }
        // Alguns aparelhos aceitam o arquivo mas não arquivo + texto juntos.
        try {
          await navigator.share({ files: [arquivo], title: "Convite de ensaio" });
          setAviso(
            "Imagem compartilhada. Cole o texto na legenda da imagem — já deixei copiado.",
          );
        } catch (e2) {
          if (ehCancelamento(e2)) return;
          if (ehComputador()) copiarImagemConvite();
          else baixarECopiar(arquivo, texto);
        }
      })
      .finally(() => setCompartilhando(false));
  };

  const baixar = () => {
    const png = prontosRef.current.chave === chave ? prontosRef.current.png : null;
    if (png) {
      baixarArquivo(png);
      setAviso("PNG baixado (1080×1920, formato status). Anexe no grupo ou poste no status pelo WhatsApp.");
      return;
    }
    setAviso("Gerando a imagem…");
    gerarArquivoFolder(ensaio, fundo, "png")
      .then((arquivo) => {
        prontosRef.current.png = arquivo;
        baixarArquivo(arquivo);
        setAviso("PNG baixado (1080×1920, formato status). Anexe no grupo ou poste no status pelo WhatsApp.");
      })
      .catch(() => setAviso("Não consegui gerar a imagem agora. Tente de novo."));
  };

  const copiar = async () => {
    const ok = await copiarTexto(textoConvite(ensaio));
    setCopiado(ok);
    if (!ok) {
      setAviso("Não consegui copiar aqui. Toque em Enviar pro WhatsApp, que já leva imagem e texto.");
    }
  };

  return (
    <div className="grid gap-2">
      {ehComputador() ? (
        <>
          <button
            type="button"
            className={btnPrimario}
            disabled={preparando || copiandoImagem}
            onClick={() => { setAviso(""); setLinkWhats(""); copiarImagemConvite(); }}
          >
            {preparando ? "Preparando imagem…" : copiandoImagem ? "Copiando imagem…" : imagemCopiada ? "1 · Imagem copiada ✓ (copiar de novo)" : "1 · Copiar imagem + legenda"}
          </button>
          <button
            type="button"
            className={btnPrimario}
            disabled={!imagemCopiada}
            onClick={() => { setLinkWhats(""); abrirWhatsComputador(); }}
          >
            2 · Abrir WhatsApp com texto
          </button>
          {!imagemCopiada && (
            <p className="text-center text-xs text-[var(--muted)]">Primeiro copie imagem + legenda (passo 1) — aí o passo 2 libera. No grupo: Ctrl+V cola a imagem, Ctrl+V na legenda cola o texto.</p>
          )}
        </>
      ) : (
        <button
          type="button"
          className={btnPrimario}
          disabled={compartilhando}
          onClick={() => { setAviso(""); setLinkWhats(""); compartilhar(); }}
        >
          {preparando ? "Preparando imagem…" : compartilhando ? "Abrindo compartilhamento…" : "💬 Enviar pro WhatsApp (imagem + texto)"}
        </button>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          className={btnSecundario}
          onClick={() => {
            setAviso("");
            setLinkWhats("");
            baixar();
          }}
        >
          ⬇ Baixar PNG
        </button>
        <button type="button" className={btnSecundario} onClick={copiar}>
          {copiado ? "Legenda copiada ✓" : "📋 Copiar texto da legenda"}
        </button>
      </div>
      {previaUrl && (
        <figure className="grid justify-items-center gap-1">
          <img
            src={previaUrl}
            alt="Imagem do convite pronta (PNG 1080×1920)"
            draggable
            className="max-h-64 w-auto rounded-xl border border-[var(--border)]"
          />
          <figcaption className="text-center text-xs text-[var(--muted)]">
            Imagem pronta: se o envio não levar, arraste ela pra conversa do
            WhatsApp, ou botão direito → Copiar imagem (no celular, segure pra
            salvar).
          </figcaption>
        </figure>
      )}
      {aviso && (
        <p role="status" className="rounded-xl bg-[var(--space-surface-alt)] px-4 py-3 text-sm">
          {aviso}
        </p>
      )}
      {linkWhats && (
        <a
          className={`${btnSecundario} inline-flex items-center justify-center text-center`}
          href={linkWhats}
          target="_blank"
          rel="noreferrer"
        >
          Abrir WhatsApp com a mensagem pronta
        </a>
      )}
      {mostrarInstrucaoStatus && (
        <p className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm leading-relaxed">
          <strong>Pro grupo:</strong> Enviar pro WhatsApp → no celular, escolha{" "}
          <strong>WhatsApp → grupo dos músicos</strong> (se abrir só a imagem,{" "}
          <strong>cole o texto na legenda</strong>, ele vai copiado junto); no
          computador são <strong>dois passos</strong>:{" "}
          <strong>1 · Copiar imagem + legenda</strong>, depois{" "}
          <strong>2 · Abrir WhatsApp</strong> — no grupo,{" "}
          <strong>Ctrl+V cola a imagem</strong> e, na legenda,{" "}
          <strong>Ctrl+V de novo cola o texto</strong>: uma mensagem só.{" "}
          <strong>Pro status:</strong> no celular, WhatsApp →{" "}
          <strong>Meu status</strong>; no computador,{" "}
          <strong>Status → câmera → cole a imagem (Ctrl+V)</strong>.
        </p>
      )}
    </div>
  );
}

/** Todos os textos do convite editáveis antes de baixar/enviar. */
function EditorTextosConvite({
  ensaio,
  tituloCadastro,
  invalidar,
}: {
  ensaio: Ensaio;
  tituloCadastro: string | null;
  invalidar: () => void;
}) {
  const textos = textosConvite(ensaio);
  const [titulo, setTitulo] = useState(textos.titulo);
  const [localidade, setLocalidade] = useState(textos.localidade);
  const [dataHora, setDataHora] = useState(textos.dataHora ?? dataHoraPadrao(ensaio));
  const [descricao, setDescricao] = useState(() =>
    ensaio.observacao.trim() ? ensaio.observacao : sortearVersiculo(),
  );
  const [rodape, setRodape] = useState(textos.rodape);
  const [aviso, setAviso] = useState("");

  const salvar = useMutation({
    mutationFn: () =>
      api.atualizarTextosConvite({
        id: ensaio.id,
        titulo: titulo.trim(),
        localidadeTexto: localidade.trim(),
        dataHoraTexto: dataHora.trim(),
        observacao: descricao.trim(),
        rodape: rodape.trim(),
      }),
    onSuccess: () => {
      setAviso("Textos salvos ✓ Já valem pra imagem e pra mensagem.");
      invalidar();
    },
    onError: (e) =>
      setAviso(
        e instanceof Error && e.message
          ? e.message
          : "Não consegui salvar os textos. Tente de novo.",
      ),
  });

  const sujo =
    titulo !== textos.titulo ||
    localidade !== textos.localidade ||
    dataHora !== (textos.dataHora ?? dataHoraPadrao(ensaio)) ||
    descricao !== ensaio.observacao ||
    rodape !== textos.rodape;

  const voltarPadrao = () => {
    setTitulo(tituloCadastro ?? tituloPadrao(ensaio));
    setLocalidade(ensaio.localidade);
    setDataHora(dataHoraPadrao(ensaio));
    setDescricao((atual) => sortearVersiculo(atual));
    setRodape(RODAPE_PADRAO);
    setAviso("Textos de volta ao padrão — toque em Salvar textos pra valer.");
  };

  return (
    <section
      aria-label="Editar textos do convite"
      className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4 text-left"
    >
      <h2 className="font-folder text-lg font-bold">✏️ Textos do convite</h2>
      <p className="mt-0.5 text-sm text-[var(--dim)]">
        Edite qualquer texto antes de baixar ou enviar. O que ficar igual ao
        padrão continua automático.
      </p>
      <div className="mt-3 grid gap-3">
        <div>
          <label htmlFor="texto-titulo" className={rotulo}>Título</label>
          <input
            {...FIELDS.atualizarTextosConvite.titulo}
            id="texto-titulo"
            className={inputCls}
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="texto-localidade" className={rotulo}>Localidade</label>
          <input
            {...FIELDS.atualizarTextosConvite.localidadeTexto}
            id="texto-localidade"
            className={inputCls}
            value={localidade}
            onChange={(e) => setLocalidade(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="texto-data-hora" className={rotulo}>Data e hora</label>
          <input
            {...FIELDS.atualizarTextosConvite.dataHoraTexto}
            id="texto-data-hora"
            className={inputCls}
            value={dataHora}
            onChange={(e) => setDataHora(e.target.value)}
          />
        </div>
        <div>
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="texto-descricao" className={rotulo}>
              Descrição (versículo)
            </label>
            <button
              type="button"
              className="mb-1 shrink-0 rounded-lg px-2 py-1 text-sm font-semibold text-[var(--accent)]"
              onClick={() => setDescricao((atual) => sortearVersiculo(atual))}
            >
              🔀 Trocar versículo
            </button>
          </div>
          <textarea
            {...FIELDS.atualizarTextosConvite.observacao}
            id="texto-descricao"
            className={inputCls}
            rows={3}
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
            placeholder="Versículo ou recado que aparece no convite"
          />
        </div>
        <div>
          <label htmlFor="texto-rodape" className={rotulo}>Rodapé</label>
          <input
            {...FIELDS.atualizarTextosConvite.rodape}
            id="texto-rodape"
            className={inputCls}
            value={rodape}
            onChange={(e) => setRodape(e.target.value)}
          />
        </div>
      </div>
      {aviso && (
        <p role="status" className="mt-3 rounded-xl bg-[var(--space-surface-alt)] px-4 py-3 text-sm">
          {aviso}
        </p>
      )}
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          className={`${btnPrimario} flex-1`}
          disabled={!sujo || salvar.isPending}
          onClick={() => {
            setAviso("");
            salvar.mutate();
          }}
        >
          {salvar.isPending ? "Salvando…" : "Salvar textos"}
        </button>
        <button type="button" className={btnSecundario} onClick={voltarPadrao}>
          Voltar ao padrão
        </button>
      </div>
    </section>
  );
}

function TelaConvite({
  ensaio,
  ilustracoes,
  tituloCadastro,
  onVoltar,
  onEnviar,
  onEditar,
  invalidar,
}: {
  ensaio: Ensaio;
  ilustracoes: Ilustracao[];
  tituloCadastro: string | null;
  onVoltar: () => void;
  onEnviar: () => void;
  onEditar: () => void;
  invalidar: () => void;
}) {
  const [aviso, setAviso] = useState("");
  const trocar = useMutation({
    mutationFn: (foto: number) => api.trocarFoto({ id: ensaio.id, foto }),
    onSuccess: invalidar,
  });
  const selecionar = useMutation({
    mutationFn: (ilustracaoId: number) =>
      api.selecionarIlustracao({ id: ensaio.id, ilustracaoId }),
    onSuccess: invalidar,
  });
  const [preparandoFundo, setPreparandoFundo] = useState(false);
  const definirFundo = useMutation({
    mutationFn: (dataUrl: string | null) =>
      api.definirFundoProprio({ id: ensaio.id, dataUrl }),
    onSuccess: invalidar,
    onError: () =>
      setAviso("Não consegui guardar essa imagem neste aparelho (armazenamento cheio?). Tente outra, menor."),
  });
  const fundoOcupado = trocar.isPending || selecionar.isPending || definirFundo.isPending || preparandoFundo;
  const escolherFundo = async (arquivo: File | undefined) => {
    if (!arquivo) return;
    setAviso("");
    setPreparandoFundo(true);
    try {
      definirFundo.mutate(await prepararFundoProprio(arquivo));
    } catch {
      setAviso("Não consegui usar essa imagem. Tente uma foto JPG ou PNG do aparelho.");
    } finally {
      setPreparandoFundo(false);
    }
  };

  return (
    <>
      <Cabecalho
        titulo="Convite"
        sub="Imagem vertical 1080×1920, pronta pro grupo e pro status. Confira os textos e compartilhe."
      />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)]">
        <div className="lg:sticky lg:top-6">
          <Folder ensaio={ensaio} ilustracoes={ilustracoes} />
        </div>
        <div className="mx-auto grid w-full max-w-sm gap-3 lg:mx-0 lg:max-w-none">
        <BotoesCompartilhar ensaio={ensaio} ilustracoes={ilustracoes} />
        <EditorTextosConvite
          ensaio={ensaio}
          tituloCadastro={tituloCadastro}
          invalidar={invalidar}
        />
        <div className="flex flex-wrap items-center justify-center gap-2" role="group" aria-label="Trocar ilustração do convite">
          {ILUSTRACOES.map((f, i) => (
            <button
              key={f}
              type="button"
              aria-label={`Usar ilustração ${i + 1} da orquestra completa`}
              aria-pressed={!ensaio.fundoProprio && ensaio.ilustracaoId == null && ensaio.foto % ILUSTRACOES.length === i}
              disabled={fundoOcupado}
              onClick={() => trocar.mutate(i)}
              className={`h-14 w-20 overflow-hidden rounded-lg border-2 ${
                !ensaio.fundoProprio && ensaio.ilustracaoId == null && ensaio.foto % ILUSTRACOES.length === i
                  ? "border-[var(--accent)]"
                  : "border-transparent opacity-70"
              }`}
            >
              <img src={f} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
          {ilustracoes.map((ilustracao, i) => (
            <button
              key={ilustracao.id}
              type="button"
              aria-label={`Usar ilustração gerada ${i + 1}`}
              aria-pressed={ensaio.ilustracaoId === ilustracao.id}
              disabled={fundoOcupado}
              onClick={() => selecionar.mutate(ilustracao.id)}
              className={`h-14 w-20 overflow-hidden rounded-lg border-2 ${
                ensaio.ilustracaoId === ilustracao.id
                  ? "border-[var(--accent)]"
                  : "border-transparent opacity-70"
              }`}
            >
              <img src={ilustracao.url} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
        <p className="text-center text-xs text-[var(--dim)]">
          Toque numa ilustração pra trocar o fundo — orquestra completa, com cordas,
          madeiras e metais. Ou use uma imagem sua:
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          {ensaio.fundoProprio && (
            <span className="h-14 w-20 overflow-hidden rounded-lg border-2 border-[var(--accent)]" title="Fundo do aparelho em uso">
              <img src={ensaio.fundoProprio} alt="Fundo escolhido do aparelho" className="h-full w-full object-cover" />
            </span>
          )}
          <label className={`${btnSecundario} cursor-pointer ${fundoOcupado ? "pointer-events-none opacity-60" : ""}`}>
            {preparandoFundo ? "Preparando imagem…" : "📷 Usar imagem do aparelho"}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              disabled={fundoOcupado}
              aria-label="Escolher imagem do aparelho como fundo do convite"
              onChange={(e) => {
                void escolherFundo(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          {ensaio.fundoProprio && (
            <button type="button" className={btnSecundario} disabled={fundoOcupado} onClick={() => definirFundo.mutate(null)}>
              Tirar fundo meu
            </button>
          )}
        </div>
        <p className="text-center text-xs text-[var(--dim)]">
          A imagem é recortada pra preencher o convite, escurecida pro texto
          aparecer e fica guardada só neste aparelho.
        </p>
        {aviso && (
          <p role="status" className="rounded-xl bg-[var(--space-surface-alt)] px-4 py-3 text-center text-sm">
            {aviso}
          </p>
        )}
        <button type="button" className={btnSecundario} onClick={onEnviar}>
          Enviar pros músicos (grupo, status e lembrete) →
        </button>
        <div className="flex gap-2">
          <button type="button" className={`${btnSecundario} flex-1`} onClick={onVoltar}>
            Voltar
          </button>
          <button type="button" className={`${btnSecundario} flex-1`} onClick={onEditar}>
            Editar convite
          </button>
        </div>
        </div>
      </div>
    </>
  );
}

function TelaEnviar({
  ensaio,
  ilustracoes,
  config,
  onVoltar,
  onConfig,
  invalidar,
}: {
  ensaio: Ensaio;
  ilustracoes: Ilustracao[];
  config: Config;
  onVoltar: () => void;
  onConfig: () => void;
  invalidar: () => void;
}) {
  const status = useMutation({
    mutationFn: (s: Ensaio["statusEnvio"]) =>
      api.definirStatusEnvio({ id: ensaio.id, statusEnvio: s }),
    onSuccess: invalidar,
  });
  const texto = useMemo(() => textoConvite(ensaio), [ensaio]);
  const textos = textosConvite(ensaio);

  return (
    <>
      <Cabecalho
        titulo="Enviar pros músicos"
        sub="Você envia daqui mesmo: nada sai sem você tocar em enviar e escolher o grupo."
      />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-5 py-4">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-folder text-xl font-bold">
              {ensaio.localidade} · {dataCurta(ensaio.data)} às {ensaio.hora}
            </h2>
            <SeloStatus status={ensaio.statusEnvio} />
          </div>
          <ul className="mt-3 grid gap-2 text-sm">
            <li>
              💬 Grupo dos músicos:{" "}
              {config.grupoWhatsapp ? (
                <strong>{config.grupoWhatsapp}</strong>
              ) : (
                <button type="button" className="font-semibold text-[var(--accent)] underline" onClick={onConfig}>
                  informar o nome do grupo
                </button>
              )}
            </li>
            <li>
              📱 Status do WhatsApp:{" "}
              <strong>{config.postarStatus ? "postar também" : "não postar"}</strong>
            </li>
            {ensaio.minhaLocalidade && config.lembreteDiaAntes && (
              <li>
                🔔 É a sua localidade: lembrete pra você em{" "}
                <strong>{diaAnterior(ensaio.data)}</strong> (1 dia antes).
              </li>
            )}
          </ul>
          <div className="mt-4">
            <BotoesCompartilhar ensaio={ensaio} ilustracoes={ilustracoes} />
          </div>
          {ensaio.minhaLocalidade && config.lembreteDiaAntes && (
            <button
              type="button"
              className={`${btnSecundario} mt-2 w-full`}
              onClick={() =>
                baixarLembreteCalendario({
                  uid: `ensaio-${ensaio.id}`,
                  titulo: `${textos.titulo || "Ensaio Musical"} — ${ensaio.localidade}`,
                  local: semCep(ensaio.endereco) || `${ensaio.cidade}/${ensaio.uf}`,
                  descricao: texto,
                  data: ensaio.data,
                  hora: ensaio.hora,
                })
              }
            >
              🔔 Adicionar lembrete ao calendário (1 dia antes)
            </button>
          )}
          <div className="mt-4 flex flex-wrap gap-2 border-t border-[var(--border)] pt-4">
            {ensaio.statusEnvio === "pendente" && (
              <>
                <button
                  type="button"
                  className="rounded-xl bg-[#1fa855] px-5 py-3 font-semibold text-white disabled:opacity-50"
                  disabled={status.isPending}
                  onClick={() => status.mutate("enviado")}
                >
                  ✓ Já enviei, marcar como enviado
                </button>
                <button
                  type="button"
                  className={btnSecundario}
                  disabled={status.isPending}
                  onClick={() => status.mutate("aprovado")}
                >
                  Deixar aprovado pra enviar
                </button>
              </>
            )}
            {ensaio.statusEnvio === "aprovado" && (
              <>
                <button
                  type="button"
                  className="rounded-xl bg-[#1fa855] px-5 py-3 font-semibold text-white disabled:opacity-50"
                  disabled={status.isPending}
                  onClick={() => status.mutate("enviado")}
                >
                  ✓ Já enviei, marcar como enviado
                </button>
                <button
                  type="button"
                  className={btnSecundario}
                  disabled={status.isPending}
                  onClick={() => status.mutate("pendente")}
                >
                  Voltar pra pendente
                </button>
              </>
            )}
            {ensaio.statusEnvio === "enviado" && (
              <button
                type="button"
                className={btnSecundario}
                disabled={status.isPending}
                onClick={() => status.mutate("pendente")}
              >
                Desfazer (voltar pra pendente)
              </button>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-5 py-4">
          <h2 className="font-folder text-xl font-bold">Texto que acompanha</h2>
          <pre className="mt-3 whitespace-pre-wrap rounded-xl bg-[var(--space-surface-alt)] px-4 py-3 font-sans text-sm leading-relaxed">
            {texto}
          </pre>
          <div className="mt-3 flex flex-wrap gap-2">
            <a
              className={`${btnSecundario} inline-flex items-center`}
              href={linkMapa(ensaio)}
              target="_blank"
              rel="noreferrer"
            >
              Abrir no mapa
            </a>
          </div>
        </section>

        <button type="button" className={btnSecundario} onClick={onVoltar}>
          ← Voltar pro convite
        </button>
      </div>
    </>
  );
}

function TelaConfig({
  config,
  ensaios,
  recorrentes,
  onAbrirConvite,
  onEditarRecorrente,
  onDuplicarRecorrente,
  onNovo,
  invalidar,
}: {
  config: Config;
  ensaios: Ensaio[];
  recorrentes: Recorrente[];
  onAbrirConvite: (id: number) => void;
  onEditarRecorrente: (r: Recorrente) => void;
  onDuplicarRecorrente: (r: Recorrente) => void;
  onNovo: () => void;
  invalidar: () => void;
}) {
  const [comum, setComum] = useState(config.minhaComum);
  const [cidade, setCidade] = useState(config.minhaCidade);
  const [uf, setUf] = useState(config.minhaUf || "SP");
  const [endereco, setEndereco] = useState(semCep(config.meuEndereco));
  const [grupo, setGrupo] = useState(config.grupoWhatsapp);
  const [postarStatus, setPostarStatus] = useState(config.postarStatus);
  const [lembrete, setLembrete] = useState(config.lembreteDiaAntes);
  const [erroBusca, setErroBusca] = useState("");
  const [resultados, setResultados] = useState<Localidade[] | null>(null);
  const [comboSel, setComboSel] = useState(-1);
  const [salvo, setSalvo] = useState(false);

  const escolherComum = (loc: Localidade, indice: number) => {
    setComboSel(indice);
    setComum(loc.nome);
    setEndereco(semCep(loc.endereco));
    setCidade(loc.cidade);
    setUf(loc.uf);
    setSalvo(false);
  };

  const buscar = useMutation({
    mutationFn: () => api.buscarLocalidades({ cidade: cidade.trim(), uf }),
    onSuccess: (r) => {
      if (r.ok) {
        setResultados(r.localidades);
        setErroBusca("");
        const unica = r.localidades.length === 1 ? r.localidades[0] : undefined;
        if (unica) escolherComum(unica, 0);
        else setComboSel(-1);
      } else {
        setResultados([]);
        setErroBusca(r.erro ?? "Não achei igrejas nessa cidade.");
      }
    },
    onError: () => setErroBusca("Não consegui consultar agora."),
  });

  const salvar = useMutation({
    mutationFn: () =>
      api.salvarConfig({
        minhaComum: comum.trim(),
        minhaCidade: cidade.trim(),
        minhaUf: uf,
        meuEndereco: semCep(endereco),
        grupoWhatsapp: grupo.trim(),
        postarStatus,
        lembreteDiaAntes: lembrete,
      }),
    onSuccess: () => {
      setSalvo(true);
      invalidar();
    },
  });

  const gerarConvite = useMutation({
    mutationFn: (recorrenteId: number) => api.gerarConviteOcorrencia({ recorrenteId }),
    onSuccess: (r) => {
      invalidar();
      onAbrirConvite(r.ensaio.id);
    },
  });
  const alternar = useMutation({
    mutationFn: (r: Recorrente) =>
      api.alternarRecorrente({ id: r.id, ativo: !r.ativo }),
    onSuccess: invalidar,
  });
  const [feriasEditando, setFeriasEditando] = useState<number | null>(null);
  const [feriasData, setFeriasData] = useState("");
  const definirFerias = useMutation({
    mutationFn: (args: { id: number; feriasAte: string | null }) =>
      api.definirFerias(args),
    onSuccess: () => {
      setFeriasEditando(null);
      setFeriasData("");
      invalidar();
    },
  });
  const [confirmarExcluirRec, setConfirmarExcluirRec] = useState<number | null>(null);
  const [excluido, setExcluido] = useState<Recorrente | null>(null);
  const excluirRec = useMutation({
    mutationFn: (r: Recorrente) => api.excluirRecorrente({ id: r.id }),
    onSuccess: (_r, r) => {
      setConfirmarExcluirRec(null);
      setExcluido(r);
      invalidar();
    },
  });
  const restaurarRec = useMutation({
    mutationFn: (r: Recorrente) => api.restaurarRecorrente({ recorrente: r }),
    onSuccess: () => {
      setExcluido(null);
      invalidar();
    },
  });

  const hoje = hojeISO();
  // Convites já gerados sem cadastro por trás (de antes) continuam listados.
  const convitesSoltos = ensaios.filter((e) => e.recorrenteId == null && e.data >= hoje);
  const cadastrados = [
    ...recorrentes.map((r) => {
      const data = proximaData(r);
      const encerrado = r.unico && data < hoje;
      return {
        chave: `rec-${r.id}`,
        data,
        hora: r.hora,
        recorrente: r as Recorrente | null,
        ensaio: null as Ensaio | null,
        encerrado,
        ordem: encerrado || !r.ativo ? 1 : 0,
      };
    }),
    ...convitesSoltos.map((e) => ({
      chave: `av-${e.id}`,
      data: e.data,
      hora: e.hora,
      recorrente: null as Recorrente | null,
      ensaio: e as Ensaio | null,
      encerrado: false,
      ordem: 0,
    })),
  ].sort(
    (a, b) =>
      a.ordem - b.ordem ||
      `${a.data}T${a.hora}`.localeCompare(`${b.data}T${b.hora}`),
  );

  return (
    <>
      <Cabecalho
        titulo="Minha localidade"
        sub="Todos os ensaios cadastrados, com a próxima data. Ensaio na sua igreja gera lembrete 1 dia antes."
      />
      {excluido && (
        <FaixaDesfazer
          texto={`Ensaio de ${excluido.localidade} (${descricaoQuando(excluido)}) excluído.`}
          ocupado={restaurarRec.isPending}
          onDesfazer={() => restaurarRec.mutate(excluido)}
          onFechar={() => setExcluido(null)}
        />
      )}
      <div className="grid items-start gap-8 lg:grid-cols-2">
      <section aria-label="Ensaios cadastrados" className="mb-8 grid gap-3 lg:mb-0">
        {cadastrados.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border)] px-5 py-8 text-center">
            <p className="font-folder text-xl font-bold">Nenhum ensaio cadastrado</p>
            <p className="mx-auto mt-2 max-w-sm text-sm text-[var(--dim)]">
              Cadastre uma vez — toda semana, uma vez por mês ou uma vez só — e gere
              o convite quando chegar perto.
            </p>
            <button type="button" className={`${btnPrimario} mt-4`} onClick={onNovo}>
              + Cadastrar ensaio
            </button>
          </div>
        ) : (
          cadastrados.map(({ chave, data, recorrente: r, ensaio: e, encerrado }) => {
            const local = r ?? e;
            if (!local) return null;
            const pausado = r != null && !r.ativo;
            const ferias = r != null && emFerias(r);
            return (
              <article
                key={chave}
                className={`rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 ${pausado || encerrado ? "opacity-60" : ""}`}
              >
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <h2 className="font-folder text-lg font-bold leading-tight">
                    {local.localidade} · {local.cidade}/{local.uf}
                  </h2>
                  {local.tipo === "regional" && (
                    <span className="text-xs font-semibold text-[var(--dim)]">Regional</span>
                  )}
                </div>
                <p className="mt-0.5 text-sm text-[var(--dim)]">
                  {r
                    ? `${r.unico ? "📌" : "🔁"} ${descricaoQuando(r)}`
                    : "📅 Convite já gerado"}
                  {pausado ? " · pausado" : ""}
                  {encerrado ? " · já passou" : ""}
                  {ferias && r?.feriasAte
                    ? ` · 🏖️ em férias até ${dataCurta(r.feriasAte)}`
                    : ""}
                </p>
                <p className="mt-1 text-sm">
                  {encerrado
                    ? "Foi em"
                    : ferias
                      ? "Volta em"
                      : r?.unico || e
                        ? "Data"
                        : "Próxima vez"}
                  :{" "}
                  <strong>
                    {diaSemana(data)}, {dataCurta(data)} às {local.hora}
                  </strong>
                  {!encerrado && quandoChip(data) ? ` (${quandoChip(data)})` : ""}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {local.minhaLocalidade && <Selo>Minha localidade</Selo>}
                  {ferias && r?.feriasAte && (
                    <Selo>{`🏖️ Em férias até ${dataCurta(r.feriasAte)}`}</Selo>
                  )}
                  {local.minhaLocalidade && config.lembreteDiaAntes && !pausado && !encerrado && !ferias && (
                    <Selo>{`🔔 Lembrete ${diaAnterior(data)}`}</Selo>
                  )}
                  {e && <SeloStatus status={e.statusEnvio} />}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {r && !pausado && !encerrado && !ferias && (
                    <button
                      type="button"
                      className="rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50"
                      disabled={gerarConvite.isPending}
                      onClick={() => gerarConvite.mutate(r.id)}
                      aria-label={`Gerar convite do ensaio em ${r.localidade}, ${dataCurta(data)}`}
                    >
                      Gerar convite
                    </button>
                  )}
                  {r && ferias && (
                    <span className="rounded-xl bg-[var(--space-surface-alt)] px-4 py-2.5 text-sm font-semibold text-[var(--dim)]">
                      Convite quando voltar das férias
                    </span>
                  )}
                  {local.minhaLocalidade &&
                    config.lembreteDiaAntes &&
                    !pausado &&
                    !encerrado &&
                    !ferias && (
                      <button
                        type="button"
                        className={btnSecundario}
                        onClick={() =>
                          baixarLembreteCalendario({
                            uid: r ? `recorrente-${r.id}-${data}` : `ensaio-${e?.id}`,
                            titulo: `${(r?.titulo ?? (e ? textosConvite(e).titulo : "")) || "Ensaio Musical"} — ${local.localidade}`,
                            local:
                              semCep(local.endereco) || `${local.cidade}/${local.uf}`,
                            descricao: `${diaSemana(data)}, ${dataLonga(data)} às ${local.hora} — ${local.localidade}, ${local.cidade}/${local.uf}`,
                            data,
                            hora: local.hora,
                          })
                        }
                        aria-label={`Adicionar lembrete de 1 dia antes do ensaio em ${local.localidade} ao calendário`}
                      >
                        🔔 Lembrete no calendário
                      </button>
                    )}
                  {e && (
                    <button
                      type="button"
                      className="rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[var(--on-accent)]"
                      onClick={() => onAbrirConvite(e.id)}
                      aria-label={`Abrir convite do ensaio em ${e.localidade}, ${dataCurta(e.data)}`}
                    >
                      Abrir convite
                    </button>
                  )}
                  {r && (
                    <>
                      <button
                        type="button"
                        className={btnSecundario}
                        onClick={() => onEditarRecorrente(r)}
                        aria-label={`Editar ensaio em ${r.localidade}`}
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        className={btnSecundario}
                        onClick={() => onDuplicarRecorrente(r)}
                        aria-label={`Duplicar ensaio em ${r.localidade}`}
                      >
                        Duplicar
                      </button>
                      {!encerrado && (
                        <button
                          type="button"
                          className={btnSecundario}
                          disabled={alternar.isPending}
                          onClick={() => alternar.mutate(r)}
                          aria-label={`${pausado ? "Retomar" : "Pausar"} ensaio em ${r.localidade}`}
                        >
                          {pausado ? "Retomar" : "Pausar"}
                        </button>
                      )}
                      {!r.unico &&
                        (ferias ? (
                          <button
                            type="button"
                            className={btnSecundario}
                            disabled={definirFerias.isPending}
                            onClick={() =>
                              definirFerias.mutate({ id: r.id, feriasAte: null })
                            }
                            aria-label={`Encerrar férias do ensaio em ${r.localidade}`}
                          >
                            Voltou das férias
                          </button>
                        ) : (
                          <button
                            type="button"
                            className={btnSecundario}
                            onClick={() => {
                              setFeriasEditando(feriasEditando === r.id ? null : r.id);
                              setFeriasData("");
                            }}
                            aria-expanded={feriasEditando === r.id}
                            aria-label={`Marcar férias do ensaio em ${r.localidade}`}
                          >
                            🏖️ Marcar férias
                          </button>
                        ))}
                      {confirmarExcluirRec === r.id ? (
                        <button
                          type="button"
                          className="rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                          disabled={excluirRec.isPending}
                          onClick={() => excluirRec.mutate(r)}
                        >
                          Excluir mesmo?
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="rounded-xl px-3 py-2.5 text-sm font-medium text-red-700"
                          onClick={() => setConfirmarExcluirRec(r.id)}
                          aria-label={`Excluir ensaio em ${r.localidade}`}
                        >
                          Excluir
                        </button>
                      )}
                    </>
                  )}
                </div>
                {r && feriasEditando === r.id && !ferias && (
                  <div className="mt-3 flex flex-wrap items-end gap-2 rounded-xl bg-[var(--space-surface-alt)] px-3 py-3">
                    <div>
                      <label htmlFor={`ferias-ate-${r.id}`} className={rotulo}>
                        Férias até (último dia)
                      </label>
                      <input
                        id={`ferias-ate-${r.id}`}
                        aria-label={`Férias até, ensaio em ${r.localidade}`}
                        type="date"
                        className={`${inputCls} w-48`}
                        value={feriasData}
                        min={hojeISO()}
                        onChange={(e) => setFeriasData(e.target.value)}
                      />
                    </div>
                    <button
                      type="button"
                      className="rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50"
                      disabled={!feriasData || definirFerias.isPending}
                      onClick={() =>
                        definirFerias.mutate({ id: r.id, feriasAte: feriasData })
                      }
                    >
                      Salvar férias
                    </button>
                    <p className="w-full text-xs text-[var(--dim)]">
                      Até essa data o ensaio não acontece e não gera convite.
                      Depois ele volta sozinho.
                    </p>
                  </div>
                )}
              </article>
            );
          })
        )}
        {gerarConvite.isError && (
          <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-900">
            Não consegui gerar o convite agora. Tente de novo.
          </p>
        )}
        <button type="button" className={btnSecundario} onClick={onNovo}>
          + Cadastrar outro ensaio
        </button>
      </section>

      <div>
      <h2 className="font-folder mb-1 text-2xl font-bold">Minha igreja e envio</h2>
      <p className="mb-4 text-sm text-[var(--dim)]">
        Sua igreja, o grupo dos músicos, status e lembrete.
      </p>
      <form
        className="grid gap-4"
        onSubmit={(ev) => {
          ev.preventDefault();
          setSalvo(false);
          salvar.mutate();
        }}
      >
        <div className="grid grid-cols-[1fr_96px] gap-2">
          <div>
            <label htmlFor="minha-cidade" className={rotulo}>Minha cidade</label>
            <input
              {...FIELDS.salvarConfig.minhaCidade}
              id="minha-cidade"
              className={inputCls}
              value={cidade}
              onChange={(e) => {
                setCidade(e.target.value);
                setSalvo(false);
              }}
              placeholder="Ex.: Itápolis"
            />
          </div>
          <div>
            <label htmlFor="minha-uf" className={rotulo}>UF</label>
            <select
              id="minha-uf"
              className={inputCls}
              value={uf}
              onChange={(e) => {
                setUf(e.target.value);
                setSalvo(false);
              }}
            >
              {UFS.map((u) => (
                <option key={u} value={u}>{u}</option>
              ))}
            </select>
          </div>
        </div>
        <button
          type="button"
          className={btnSecundario}
          disabled={buscar.isPending || cidade.trim().length < 2}
          onClick={() => buscar.mutate()}
        >
          {buscar.isPending ? "Buscando…" : "🔎 Buscar minha igreja no relatório"}
        </button>
        {erroBusca && (
          <p role="alert" className="rounded-xl bg-[var(--space-surface-alt)] px-4 py-3 text-sm">
            {erroBusca}
          </p>
        )}
        {resultados && resultados.length > 0 && (
          <div>
            <label htmlFor="combo-minha-igreja" className={rotulo}>
              Escolha a sua igreja ({resultados.length}{" "}
              {resultados.length === 1 ? "encontrada" : "encontradas"})
            </label>
            <select
              id="combo-minha-igreja"
              aria-label="Escolha a sua igreja"
              className={inputCls}
              value={comboSel}
              onChange={(e) => {
                const indice = Number(e.target.value);
                const loc = resultados[indice];
                if (loc) escolherComum(loc, indice);
              }}
            >
              <option value={-1}>Toque pra escolher…</option>
              {resultados.map((loc, i) => (
                <option key={`${loc.nome}-${loc.endereco}`} value={i}>
                  {loc.nome} — {semCep(loc.endereco)}
                </option>
              ))}
            </select>
          </div>
        )}
        <div>
          <label htmlFor="minha-comum" className={rotulo}>Minha igreja (comum)</label>
          <input
            {...FIELDS.salvarConfig.minhaComum}
            id="minha-comum"
            className={inputCls}
            value={comum}
            onChange={(e) => {
              setComum(e.target.value);
              setSalvo(false);
            }}
            placeholder="Ex.: Central"
          />
        </div>
        <div>
          <label htmlFor="meu-endereco" className={rotulo}>Endereço da minha igreja</label>
          <input
            {...FIELDS.salvarConfig.meuEndereco}
            id="meu-endereco"
            className={inputCls}
            value={endereco}
            onChange={(e) => {
              setEndereco(e.target.value);
              setSalvo(false);
            }}
            placeholder="Rua, número, bairro"
          />
        </div>
        <div>
          <label htmlFor="grupo" className={rotulo}>Grupo de WhatsApp dos músicos</label>
          <input
            {...FIELDS.salvarConfig.grupoWhatsapp}
            id="grupo"
            className={inputCls}
            value={grupo}
            onChange={(e) => {
              setGrupo(e.target.value);
              setSalvo(false);
            }}
            placeholder="Nome exato do grupo"
          />
        </div>
        <label className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
          <input
            type="checkbox"
            className="h-5 w-5 accent-[#b8862b]"
            aria-label="Postar no status do WhatsApp"
            checked={postarStatus}
            onChange={(e) => {
              setPostarStatus(e.target.checked);
              setSalvo(false);
            }}
          />
          <span className="text-sm">
            <strong>Postar no status</strong>
            <span className="block text-[var(--dim)]">
              Ao aprovar, o convite também vai pro seu status do WhatsApp.
            </span>
          </span>
        </label>
        <label className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
          <input
            type="checkbox"
            className="h-5 w-5 accent-[#b8862b]"
            aria-label="Lembrete 1 dia antes"
            checked={lembrete}
            onChange={(e) => {
              setLembrete(e.target.checked);
              setSalvo(false);
            }}
          />
          <span className="text-sm">
            <strong>Lembrete 1 dia antes</strong>
            <span className="block text-[var(--dim)]">
              Quando o ensaio for na minha localidade.
            </span>
          </span>
        </label>
        {salvar.isError && (
          <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-900">
            Não consegui salvar. Tente de novo.
          </p>
        )}
        {salvo && (
          <p role="status" className="rounded-xl bg-green-50 px-4 py-3 text-sm font-medium text-green-900 dark:bg-green-950/40 dark:text-green-200">
            ✅ Salvo!
          </p>
        )}
        <button type="submit" className={btnPrimario} disabled={salvar.isPending}>
          {salvar.isPending ? "Salvando…" : "Salvar"}
        </button>
      </form>
      </div>
      </div>
    </>
  );
}
