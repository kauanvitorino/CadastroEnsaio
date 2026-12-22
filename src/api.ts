// Versão GitHub Pages: sem servidor. Ensaios cadastrados (recorrentes,
// únicos e convites gerados), minha localidade, grupo de WhatsApp e
// lembrete ficam no aparelho de quem usa (localStorage) — não sobem para
// nenhum servidor e não sincronizam entre celular e computador. Os
// cadastros do Space não migram pra cá: começa vazio e a pessoa cadastra
// os ensaios dela neste aparelho.
//
// A busca de localidades usa a base pública do relatório CCB
// (bibliaccb.com.br) embutida no site (igrejas.json, coletada em
// 2026-12-22): consultar bibliaccb.com.br direto do navegador não
// funciona porque o site não manda Access-Control-Allow-Origin, e o
// navegador bloqueia a leitura (CORS). A base é baixada do próprio
// site na primeira busca e fica em cache; a busca em si é local,
// funciona até offline depois da primeira vez. Cidade fora da base
// (ou base indisponível) cai no cadastro na mão, como antes.
//
// "Gerar ilustração nova" era do servidor e não existe aqui: o convite
// usa as 4 ilustrações geradas que já vêm embutidas no site.

export type Ensaio = {
  id: number;
  localidade: string;
  cidade: string;
  uf: string;
  endereco: string;
  latitude: number | null;
  longitude: number | null;
  data: string; // AAAA-MM-DD (dia do ensaio)
  hora: string; // HH:MM
  tipo: "local" | "regional";
  minhaLocalidade: boolean;
  foto: number;
  // Ilustração gerada escolhida; na versão Pages sempre null (valem as 4 fixas).
  ilustracaoId: number | null;
  // Fundo escolhido do aparelho (dataURL JPEG reduzida, recorte 9:16);
  // null/ausente = ilustração embutida. Fica só neste aparelho.
  fundoProprio?: string | null;
  // Ensaio gerado a partir de um recorrente (ocorrência com convite); null = avulso.
  recorrenteId: number | null;
  statusEnvio: "pendente" | "aprovado" | "enviado";
  observacao: string;
  // Textos do convite editados na tela do convite; null = padrão automático,
  // "" = em branco de propósito, texto = como a pessoa escreveu.
  titulo: string | null;
  localidadeTexto: string | null;
  dataHoraTexto: string | null;
  rodape: string | null;
};

export type Recorrente = {
  id: number;
  localidade: string;
  cidade: string;
  uf: string;
  endereco: string;
  latitude: number | null;
  longitude: number | null;
  hora: string; // HH:MM
  tipo: "local" | "regional";
  minhaLocalidade: boolean;
  observacao: string;
  padrao: "semanal" | "mensal";
  diaSemana: number; // 0=domingo … 6=sábado
  ordemMes: number | null; // mensal: 1..5, -1 = último; semanal: null
  // "É único": acontece uma vez só, no mês/ano indicados, e não repete.
  unico: boolean;
  mesUnico: number | null; // 1..12 quando unico
  anoUnico: number | null;
  // Título que sai no convite (ex.: "Ensaio GEM"); null = padrão pelo tipo.
  titulo: string | null;
  // Em férias até esta data (AAAA-MM-DD): ocorrências até aí não acontecem
  // e não geram convite; a próxima é a primeira depois das férias.
  feriasAte: string | null;
  ativo: boolean;
};

export type Ilustracao = { id: number; url: string };

export type Config = {
  minhaComum: string;
  minhaCidade: string;
  minhaUf: string;
  meuEndereco: string;
  grupoWhatsapp: string;
  postarStatus: boolean;
  lembreteDiaAntes: boolean;
};

export type Dados = {
  ensaios: Ensaio[];
  recorrentes: Recorrente[];
  ilustracoes: Ilustracao[];
  config: Config;
};

export type Localidade = {
  nome: string;
  endereco: string;
  cidade: string;
  uf: string;
  latitude: number | null;
  longitude: number | null;
};

type EnsaioInput = {
  localidade: string;
  cidade: string;
  uf: string;
  endereco: string;
  latitude: number | null;
  longitude: number | null;
  data: string;
  hora: string;
  tipo: "local" | "regional";
  minhaLocalidade: boolean;
  observacao: string;
};

type RecorrenteInput = {
  localidade: string;
  cidade: string;
  uf: string;
  endereco: string;
  latitude: number | null;
  longitude: number | null;
  hora: string;
  tipo: "local" | "regional";
  minhaLocalidade: boolean;
  observacao: string;
  padrao: "semanal" | "mensal";
  diaSemana: number;
  ordemMes: number | null;
  unico: boolean;
  mesUnico: number | null;
  anoUnico: number | null;
  titulo: string;
  feriasAte: string | null;
};

type Estado = {
  ensaios: Ensaio[];
  recorrentes: Recorrente[];
  config: Config;
  proximoEnsaioId: number;
  proximoRecorrenteId: number;
};

const CHAVE = "cadastro-ensaio:dados:v1";

const CONFIG_PADRAO: Config = {
  minhaComum: "",
  minhaCidade: "",
  minhaUf: "",
  meuEndereco: "",
  grupoWhatsapp: "",
  postarStatus: true,
  lembreteDiaAntes: true,
};

function estadoVazio(): Estado {
  return {
    ensaios: [],
    recorrentes: [],
    config: { ...CONFIG_PADRAO },
    proximoEnsaioId: 1,
    proximoRecorrenteId: 1,
  };
}

function lerEstado(): Estado {
  try {
    const bruto = window.localStorage.getItem(CHAVE);
    if (!bruto) return estadoVazio();
    const parsed = JSON.parse(bruto) as Partial<Estado>;
    const base = estadoVazio();
    return {
      ensaios: Array.isArray(parsed.ensaios) ? parsed.ensaios : base.ensaios,
      recorrentes: Array.isArray(parsed.recorrentes)
        ? parsed.recorrentes
        : base.recorrentes,
      config: { ...CONFIG_PADRAO, ...(parsed.config ?? {}) },
      proximoEnsaioId:
        typeof parsed.proximoEnsaioId === "number" ? parsed.proximoEnsaioId : 1,
      proximoRecorrenteId:
        typeof parsed.proximoRecorrenteId === "number"
          ? parsed.proximoRecorrenteId
          : 1,
    };
  } catch {
    return estadoVazio();
  }
}

function gravarEstado(estado: Estado): void {
  try {
    window.localStorage.setItem(CHAVE, JSON.stringify(estado));
  } catch {
    throw new Error(
      "Não consegui guardar neste aparelho (armazenamento cheio ou bloqueado). Libere espaço no navegador e tente de novo.",
    );
  }
}

/** Tira o CEP do endereço (endereço sem CEP em tudo). */
function semCep(endereco: string): string {
  return endereco
    .replace(/\s*[•·,-]?\s*CEP\s*:?\s*\d{5}-?\d{3}\b/gi, "")
    .replace(/\s*[•·]\s*\d{5}-\d{3}\b/g, "")
    .replace(/\s{2,}/g, " ")
    .replace(/\s*[•·,-]\s*$/, "")
    .trim();
}

// Versículos sobre louvar ao Senhor pra descrição do convite (mesma lista
// da tela em App.tsx — manter as duas iguais).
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

function versiculoSorteado(): string {
  return VERSICULOS[Math.floor(Math.random() * VERSICULOS.length)] ?? VERSICULOS[0] ?? "";
}

/** Hoje (AAAA-MM-DD) no fuso de quem usa. */
function hojeLocal(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function isoDe(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/**
 * Data de um dia da semana numa ordem do mês (1ª–5ª ou última).
 * Null quando a ordem não existe no mês (ex.: 5º sábado de um mês com 4).
 */
function dataNoMes(
  ano: number,
  mes0: number,
  ordem: number,
  diaSemana: number,
): Date | null {
  if (ordem === -1) {
    const ultimoDia = new Date(ano, mes0 + 1, 0);
    const diff = (ultimoDia.getDay() - diaSemana + 7) % 7;
    return new Date(ano, mes0, ultimoDia.getDate() - diff);
  }
  const primeiro = new Date(ano, mes0, 1);
  const diff = (diaSemana - primeiro.getDay() + 7) % 7;
  const dia = 1 + diff + (ordem - 1) * 7;
  const ultimoDia = new Date(ano, mes0 + 1, 0).getDate();
  return dia <= ultimoDia ? new Date(ano, mes0, dia) : null;
}

/** Primeira ocorrência >= a data dada (semanal ou mensal); único = a data dele. */
function ocorrenciaAPartirDe(
  r: Pick<
    Recorrente,
    "padrao" | "diaSemana" | "ordemMes" | "unico" | "mesUnico" | "anoUnico"
  >,
  apartirDe: string,
): string {
  if (r.unico && r.mesUnico != null && r.anoUnico != null) {
    // Único é num mês certo: 5ª que não existe ali cai na última do mês.
    const data =
      dataNoMes(r.anoUnico, r.mesUnico - 1, r.ordemMes ?? -1, r.diaSemana) ??
      dataNoMes(r.anoUnico, r.mesUnico - 1, -1, r.diaSemana);
    return isoDe(data ?? new Date(`${apartirDe}T12:00:00`));
  }
  const base = new Date(`${apartirDe}T12:00:00`);
  if (r.padrao === "semanal") {
    const diff = (r.diaSemana - base.getDay() + 7) % 7;
    base.setDate(base.getDate() + diff);
    return isoDe(base);
  }
  const ordem = r.ordemMes ?? -1;
  for (let desloc = 0; desloc < 24; desloc++) {
    const candidato = dataNoMes(
      base.getFullYear(),
      base.getMonth() + desloc,
      ordem,
      r.diaSemana,
    );
    if (candidato && isoDe(candidato) >= apartirDe) return isoDe(candidato);
  }
  return apartirDe;
}

/**
 * Data da próxima ocorrência (>= hoje) de um recorrente; único = a data dele.
 * Em férias (feriasAte), ocorrências até o fim das férias não acontecem:
 * a próxima é a primeira depois delas.
 */
function proximaOcorrencia(
  r: Pick<
    Recorrente,
    | "padrao"
    | "diaSemana"
    | "ordemMes"
    | "unico"
    | "mesUnico"
    | "anoUnico"
    | "feriasAte"
  >,
  hoje: string,
): string {
  if (r.unico) return ocorrenciaAPartirDe(r, hoje);
  const apartirDe =
    r.feriasAte && r.feriasAte >= hoje
      ? isoDe(new Date(new Date(`${r.feriasAte}T12:00:00`).getTime() + 86_400_000))
      : hoje;
  return ocorrenciaAPartirDe(r, apartirDe);
}

function dataCurtaBR(data: string): string {
  const [ano = "", mes = "", dia = ""] = data.split("-");
  return `${dia}/${mes}/${ano}`;
}

function slugify(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function validarComum(args: {
  localidade: string;
  cidade: string;
  uf: string;
  hora: string;
}): void {
  if (!args.localidade.trim()) throw new Error("Informe a localidade (comum).");
  if (!args.cidade.trim()) throw new Error("Informe a cidade.");
  if (args.uf.trim().length !== 2) throw new Error("UF com 2 letras.");
  if (!/^\d{2}:\d{2}$/.test(args.hora)) throw new Error("Escolha a hora do ensaio.");
}

/** Valores gravados de um recorrente a partir da entrada da tela. */
function valoresRecorrente(
  args: RecorrenteInput,
): Omit<Recorrente, "id" | "ativo"> {
  validarComum(args);
  if (args.unico && (args.mesUnico == null || args.anoUnico == null)) {
    throw new Error("Ensaio único precisa do mês e do ano (ex.: dezembro de 2026).");
  }
  // Único é sempre ordem do mês + dia num mês certo (último domingo de dezembro).
  const padrao = args.unico ? "mensal" : args.padrao;
  return {
    localidade: args.localidade.trim(),
    cidade: args.cidade.trim(),
    uf: args.uf.trim().toUpperCase(),
    endereco: semCep(args.endereco),
    latitude: args.latitude,
    longitude: args.longitude,
    hora: args.hora,
    tipo: args.tipo,
    minhaLocalidade: args.minhaLocalidade,
    observacao: args.observacao.trim(),
    padrao,
    diaSemana: args.diaSemana,
    ordemMes: padrao === "mensal" ? (args.ordemMes ?? -1) : null,
    unico: args.unico,
    mesUnico: args.unico ? args.mesUnico : null,
    anoUnico: args.unico ? args.anoUnico : null,
    titulo: args.titulo.trim() ? args.titulo.trim() : null,
    // Único não tem férias: ou acontece na data, ou edita/exclui o cadastro.
    feriasAte: args.unico ? null : args.feriasAte,
  };
}

function acharEnsaio(estado: Estado, id: number): Ensaio {
  const ensaio = estado.ensaios.find((e) => e.id === id);
  if (!ensaio) throw new Error("Ensaio não encontrado.");
  return ensaio;
}

function acharRecorrente(estado: Estado, id: number): Recorrente {
  const recorrente = estado.recorrentes.find((r) => r.id === id);
  if (!recorrente) throw new Error("Ensaio recorrente não encontrado.");
  return recorrente;
}

// Base de igrejas embutida no site (src/igrejas.json, copiada pra
// docs/ no build): cidades do Brasil da base pública do relatório CCB,
// coletadas em 2026-12-22. Formato compacto:
// { cidades: { "sp/itapolis": ["Itápolis", [[nome, endereço sem CEP,
// latitude, longitude], ...]] } }
type BaseIgrejas = {
  fonte: string;
  coletadoEm: string;
  cidades: Record<
    string,
    [string, [string, string, number | null, number | null][]]
  >;
};

let baseIgrejasPromise: Promise<BaseIgrejas> | null = null;

function carregarBaseIgrejas(): Promise<BaseIgrejas> {
  if (!baseIgrejasPromise) {
    const url = new URL("igrejas.json", window.location.href).toString();
    baseIgrejasPromise = fetch(url, {
      signal: AbortSignal.timeout(30000),
    }).then(async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as BaseIgrejas;
    });
    // Se falhar, libera pra tentar de novo na próxima busca.
    baseIgrejasPromise.catch(() => {
      baseIgrejasPromise = null;
    });
  }
  return baseIgrejasPromise;
}

export const api = {
  async listar(_args: Record<string, never>): Promise<Dados> {
    const estado = lerEstado();
    return {
      ensaios: [...estado.ensaios].sort(
        (a, b) => a.data.localeCompare(b.data) || a.hora.localeCompare(b.hora),
      ),
      recorrentes: [...estado.recorrentes].sort((a, b) => a.id - b.id),
      // Sem servidor não há galeria de ilustrações geradas: valem as 4 fixas.
      ilustracoes: [],
      config: { ...estado.config, meuEndereco: semCep(estado.config.meuEndereco) },
    };
  },

  async buscarLocalidades(args: { cidade: string; uf: string }): Promise<{
    ok: boolean;
    erro: string | null;
    fonteUrl: string;
    localidades: Localidade[];
  }> {
    const uf = args.uf.trim().toLowerCase();
    const url = `https://bibliaccb.com.br/relatorio-ccb/br/${uf}/${slugify(args.cidade)}`;
    let base: BaseIgrejas;
    try {
      base = await carregarBaseIgrejas();
    } catch {
      return {
        ok: false,
        erro: "Não consegui carregar a base de igrejas do site agora. Tente de novo ou cadastre a localidade na mão.",
        fonteUrl: url,
        localidades: [],
      };
    }
    const achada = base.cidades[`${uf}/${slugify(args.cidade)}`];
    if (!achada) {
      return {
        ok: false,
        erro: `Não achei ${args.cidade}/${args.uf.toUpperCase()} na base de igrejas do site. Confira a grafia ou cadastre a localidade na mão.`,
        fonteUrl: url,
        localidades: [],
      };
    }
    const [cidade, igrejas] = achada;
    const localidades: Localidade[] = igrejas.map(
      ([nome, endereco, latitude, longitude]) => ({
        nome,
        endereco: semCep(endereco),
        cidade,
        uf: uf.toUpperCase(),
        latitude,
        longitude,
      }),
    );
    if (localidades.length === 0) {
      return {
        ok: false,
        erro: "Essa cidade está na base, mas sem congregações listadas. Cadastre a localidade na mão.",
        fonteUrl: url,
        localidades: [],
      };
    }
    return { ok: true, erro: null, fonteUrl: url, localidades };
  },

  async criarEnsaio(args: EnsaioInput): Promise<{ ensaio: Ensaio }> {
    validarComum(args);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(args.data)) {
      throw new Error("Escolha a data do ensaio.");
    }
    const estado = lerEstado();
    const ensaio: Ensaio = {
      id: estado.proximoEnsaioId++,
      localidade: args.localidade.trim(),
      cidade: args.cidade.trim(),
      uf: args.uf.trim().toUpperCase(),
      endereco: semCep(args.endereco),
      latitude: args.latitude,
      longitude: args.longitude,
      data: args.data,
      hora: args.hora,
      tipo: args.tipo,
      minhaLocalidade: args.minhaLocalidade,
      foto: 0,
      ilustracaoId: null,
      fundoProprio: null,
      recorrenteId: null,
      statusEnvio: "pendente",
      observacao: args.observacao.trim(),
      titulo: null,
      localidadeTexto: null,
      dataHoraTexto: null,
      rodape: null,
    };
    estado.ensaios.push(ensaio);
    gravarEstado(estado);
    return { ensaio };
  },

  async atualizarEnsaio(
    args: { id: number } & EnsaioInput,
  ): Promise<{ ensaio: Ensaio }> {
    validarComum(args);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(args.data)) {
      throw new Error("Escolha a data do ensaio.");
    }
    const estado = lerEstado();
    const ensaio = acharEnsaio(estado, args.id);
    Object.assign(ensaio, {
      localidade: args.localidade.trim(),
      cidade: args.cidade.trim(),
      uf: args.uf.trim().toUpperCase(),
      endereco: semCep(args.endereco),
      latitude: args.latitude,
      longitude: args.longitude,
      data: args.data,
      hora: args.hora,
      tipo: args.tipo,
      minhaLocalidade: args.minhaLocalidade,
      observacao: args.observacao.trim(),
    });
    gravarEstado(estado);
    return { ensaio };
  },

  async excluirEnsaio(args: { id: number }): Promise<{ ok: boolean }> {
    const estado = lerEstado();
    estado.ensaios = estado.ensaios.filter((e) => e.id !== args.id);
    gravarEstado(estado);
    return { ok: true };
  },

  async restaurarEnsaio(args: { ensaio: Ensaio }): Promise<{ ensaio: Ensaio }> {
    const estado = lerEstado();
    const existente = estado.ensaios.find((e) => e.id === args.ensaio.id);
    if (existente) return { ensaio: existente };
    const ensaio = { ...args.ensaio, endereco: semCep(args.ensaio.endereco) };
    estado.ensaios.push(ensaio);
    estado.proximoEnsaioId = Math.max(estado.proximoEnsaioId, ensaio.id + 1);
    gravarEstado(estado);
    return { ensaio };
  },

  async trocarFoto(args: { id: number; foto: number }): Promise<{ ensaio: Ensaio }> {
    const estado = lerEstado();
    const ensaio = acharEnsaio(estado, args.id);
    ensaio.foto = args.foto;
    ensaio.ilustracaoId = null;
    ensaio.fundoProprio = null;
    gravarEstado(estado);
    return { ensaio };
  },

  async selecionarIlustracao(args: {
    id: number;
    ilustracaoId: number;
  }): Promise<{ ensaio: Ensaio }> {
    // Sem galeria gerada na versão Pages; mantém a chamada inofensiva.
    const estado = lerEstado();
    const ensaio = acharEnsaio(estado, args.id);
    ensaio.ilustracaoId = null;
    ensaio.fundoProprio = null;
    gravarEstado(estado);
    return { ensaio };
  },

  /** Fundo do aparelho (dataURL reduzida) ou null pra voltar às ilustrações. */
  async definirFundoProprio(args: {
    id: number;
    dataUrl: string | null;
  }): Promise<{ ensaio: Ensaio }> {
    const estado = lerEstado();
    const ensaio = acharEnsaio(estado, args.id);
    ensaio.fundoProprio = args.dataUrl;
    gravarEstado(estado);
    return { ensaio };
  },

  async atualizarTextosConvite(args: {
    id: number;
    titulo: string;
    localidadeTexto: string;
    dataHoraTexto: string;
    observacao: string;
    rodape: string;
  }): Promise<{ ensaio: Ensaio }> {
    const estado = lerEstado();
    const ensaio = acharEnsaio(estado, args.id);
    // Padrões automáticos (iguais aos da tela): salvar o padrão grava null
    // pra continuar acompanhando tipo/localidade/data se mudarem depois.
    const tituloPadrao =
      ensaio.tipo === "regional" ? "Ensaio Musical Regional" : "Ensaio Musical";
    const dataRef = new Date(`${ensaio.data}T12:00:00`);
    const diaSemanaTxt = new Intl.DateTimeFormat("pt-BR", {
      weekday: "long",
    }).format(dataRef);
    const dataLongaTxt = new Intl.DateTimeFormat("pt-BR", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(dataRef);
    const dataHoraPadrao = `${diaSemanaTxt.charAt(0).toUpperCase()}${diaSemanaTxt.slice(1)}, ${dataLongaTxt} às ${ensaio.hora}`;
    const rodapePadrao = "Deus abençoe a todos 🙏";
    const titulo = args.titulo.trim();
    const localidadeTexto = args.localidadeTexto.trim();
    const dataHoraTexto = args.dataHoraTexto.trim();
    const rodape = args.rodape.trim();
    ensaio.titulo = titulo === tituloPadrao ? null : titulo;
    ensaio.localidadeTexto =
      localidadeTexto === ensaio.localidade ? null : localidadeTexto;
    ensaio.dataHoraTexto = dataHoraTexto === dataHoraPadrao ? null : dataHoraTexto;
    ensaio.observacao = args.observacao.trim();
    ensaio.rodape = rodape === rodapePadrao ? null : rodape;
    gravarEstado(estado);
    return { ensaio };
  },

  async definirStatusEnvio(args: {
    id: number;
    statusEnvio: "pendente" | "aprovado" | "enviado";
  }): Promise<{ ensaio: Ensaio }> {
    const estado = lerEstado();
    const ensaio = acharEnsaio(estado, args.id);
    ensaio.statusEnvio = args.statusEnvio;
    gravarEstado(estado);
    return { ensaio };
  },

  async criarRecorrente(
    args: RecorrenteInput,
  ): Promise<{ recorrente: Recorrente }> {
    const estado = lerEstado();
    const recorrente: Recorrente = {
      id: estado.proximoRecorrenteId++,
      ...valoresRecorrente(args),
      ativo: true,
    };
    estado.recorrentes.push(recorrente);
    gravarEstado(estado);
    return { recorrente };
  },

  async atualizarRecorrente(
    args: { id: number } & RecorrenteInput,
  ): Promise<{ recorrente: Recorrente }> {
    const estado = lerEstado();
    const recorrente = acharRecorrente(estado, args.id);
    Object.assign(recorrente, valoresRecorrente(args));
    gravarEstado(estado);
    return { recorrente };
  },

  async excluirRecorrente(args: { id: number }): Promise<{ ok: boolean }> {
    const estado = lerEstado();
    estado.recorrentes = estado.recorrentes.filter((r) => r.id !== args.id);
    gravarEstado(estado);
    return { ok: true };
  },

  async restaurarRecorrente(args: {
    recorrente: Recorrente;
  }): Promise<{ recorrente: Recorrente }> {
    const estado = lerEstado();
    const existente = estado.recorrentes.find((r) => r.id === args.recorrente.id);
    if (existente) return { recorrente: existente };
    const recorrente = {
      ...args.recorrente,
      endereco: semCep(args.recorrente.endereco),
    };
    estado.recorrentes.push(recorrente);
    estado.proximoRecorrenteId = Math.max(
      estado.proximoRecorrenteId,
      recorrente.id + 1,
    );
    gravarEstado(estado);
    return { recorrente };
  },

  async alternarRecorrente(args: {
    id: number;
    ativo: boolean;
  }): Promise<{ recorrente: Recorrente }> {
    const estado = lerEstado();
    const recorrente = acharRecorrente(estado, args.id);
    recorrente.ativo = args.ativo;
    gravarEstado(estado);
    return { recorrente };
  },

  async definirFerias(args: {
    id: number;
    feriasAte: string | null;
    titulo?: string;
  }): Promise<{ recorrente: Recorrente }> {
    const estado = lerEstado();
    const recorrente = acharRecorrente(estado, args.id);
    recorrente.feriasAte = recorrente.unico ? null : args.feriasAte;
    if (args.titulo !== undefined) {
      recorrente.titulo = args.titulo.trim() ? args.titulo.trim() : null;
    }
    gravarEstado(estado);
    return { recorrente };
  },

  async gerarConviteOcorrencia(args: {
    recorrenteId: number;
  }): Promise<{ ensaio: Ensaio }> {
    const estado = lerEstado();
    const rec = estado.recorrentes.find((r) => r.id === args.recorrenteId);
    if (!rec) throw new Error("Ensaio não encontrado.");
    const hoje = hojeLocal();
    if (!rec.ativo) {
      throw new Error(
        "Esse ensaio está pausado. Retome em Minha localidade pra gerar o convite.",
      );
    }
    if (rec.feriasAte && hoje <= rec.feriasAte) {
      throw new Error(
        `Esse ensaio está em férias até ${dataCurtaBR(rec.feriasAte)}. O convite libera quando ele voltar.`,
      );
    }
    const data = proximaOcorrencia(rec, hoje);
    if (rec.feriasAte && data <= rec.feriasAte) {
      throw new Error(
        `Essa data cai nas férias (até ${dataCurtaBR(rec.feriasAte)}), então não gera convite.`,
      );
    }
    if (rec.unico && data < hoje) {
      throw new Error(
        "Esse ensaio único já passou. Edite o mês ou duplique pra uma data nova.",
      );
    }
    const existente = estado.ensaios.find(
      (e) => e.recorrenteId === rec.id && e.data === data,
    );
    if (existente) return { ensaio: existente };
    const ensaio: Ensaio = {
      id: estado.proximoEnsaioId++,
      localidade: rec.localidade,
      cidade: rec.cidade,
      uf: rec.uf,
      endereco: semCep(rec.endereco),
      latitude: rec.latitude,
      longitude: rec.longitude,
      data,
      hora: rec.hora,
      tipo: rec.tipo,
      minhaLocalidade: rec.minhaLocalidade,
      foto: 0,
      ilustracaoId: null,
      fundoProprio: null,
      recorrenteId: rec.id,
      statusEnvio: "pendente",
      // Cadastro antigo sem descrição: convite já nasce com um versículo.
      observacao: rec.observacao.trim() ? rec.observacao : versiculoSorteado(),
      // Título do cadastro (ex.: "Ensaio GEM"); null = padrão pelo tipo.
      titulo: rec.titulo,
      localidadeTexto: null,
      dataHoraTexto: null,
      rodape: null,
    };
    estado.ensaios.push(ensaio);
    gravarEstado(estado);
    return { ensaio };
  },

  async salvarConfig(args: Config): Promise<{ config: Config }> {
    const estado = lerEstado();
    estado.config = {
      minhaComum: args.minhaComum.trim(),
      minhaCidade: args.minhaCidade.trim(),
      minhaUf: args.minhaUf.trim().toUpperCase(),
      meuEndereco: semCep(args.meuEndereco),
      grupoWhatsapp: args.grupoWhatsapp.trim(),
      postarStatus: args.postarStatus,
      lembreteDiaAntes: args.lembreteDiaAntes,
    };
    gravarEstado(estado);
    return { config: estado.config };
  },
};
