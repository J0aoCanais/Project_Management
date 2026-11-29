// Texto da Política de Privacidade (página pública /politica-de-privacidade).
// Segue as secções da política do site do cliente e junta o que o RGPD exige e lá falta:
// categorias de dados, fundamento legal, prazo de conservação, reclamação à CNPD e cookies.

export interface PolicySection {
  id: string;
  title: string;
  paragraphs: string[];
  items?: string[];
}

export interface DataController {
  name: string;
  address: string;
  nipc: string;
  phone: string;
  email: string;
}

const TO_CONFIRM = "A confirmar";

// TODO: confirmar com o cliente que entidade é a responsável pelo tratamento
// (no site atual aparece a Reclick - Comunicação e Imagem, Lda.) e preencher os dados.
export const dataController: DataController = {
  name: TO_CONFIRM,
  address: TO_CONFIRM,
  nipc: TO_CONFIRM,
  phone: TO_CONFIRM,
  email: TO_CONFIRM,
};

// TODO: definir com o cliente o prazo de conservação concreto.
const RETENTION_PERIOD = "[prazo a definir com o cliente]";

const sections: PolicySection[] = [
  {
    id: "informacao-e-consentimento",
    title: "Informação e consentimento",
    paragraphs: [
      "Esta política explica como tratamos os dados pessoais, nos termos do Regulamento Geral sobre a Proteção de Dados (Regulamento (UE) 2016/679, RGPD) e da Lei n.º 58/2019, de 8 de agosto. Dados pessoais são quaisquer informações relativas a uma pessoa singular identificada ou identificável.",
      "Ao enviar os seus dados e aceitar esta política, presta o seu consentimento informado, expresso, livre e inequívoco para que sejam tratados para as finalidades indicadas abaixo. Os campos assinalados com * são obrigatórios; sem eles não é possível responder ao seu pedido.",
      "Não pedimos dados sobre origem racial ou étnica, opiniões políticas, convicções religiosas ou filosóficas, filiação sindical, saúde, vida sexual, dados genéticos ou biométricos.",
      "Sem o seu consentimento prévio, os dados não são cedidos a outras entidades nem transferidos para fora do Espaço Económico Europeu.",
    ],
  },
  {
    id: "dados-recolhidos",
    title: "Dados que recolhemos",
    paragraphs: ["Recolhemos apenas os dados que nos fornece em pedidos de contacto, propostas ou marcações de visitas:"],
    items: [
      "Identificação: nome.",
      "Contactos: telemóvel e email.",
      "Dados do imóvel: morada, tipologia, área, estado de conservação, preço pretendido e outras informações que nos envie sobre o imóvel.",
    ],
  },
  {
    id: "fundamento-legal",
    title: "Fundamento legal",
    paragraphs: [
      "O tratamento baseia-se no seu consentimento (artigo 6.º, n.º 1, alínea a) do RGPD). Pode retirá-lo a qualquer momento, sem afetar a licitude do tratamento feito até essa data.",
    ],
  },
  {
    id: "finalidades",
    title: "Finalidades do tratamento",
    paragraphs: ["Os dados pessoais são tratados apenas para:"],
    items: [
      "Preparar e apresentar propostas de compra e de venda de imóveis.",
      "Enviar comunicações promocionais e de marketing direto, se o tiver autorizado.",
      "Verificar, manter e melhorar os nossos sistemas e fazer análises estatísticas.",
    ],
  },
  {
    id: "conservacao",
    title: "Prazo de conservação",
    paragraphs: [
      `Os dados são conservados durante ${RETENTION_PERIOD} a contar do último contacto, ou até retirar o consentimento, se for antes. Findo esse prazo, são apagados ou anonimizados, salvo se a lei obrigar a guardá-los durante mais tempo.`,
    ],
  },
  {
    id: "seguranca",
    title: "Medidas de segurança",
    paragraphs: [
      "Aplicamos medidas técnicas e organizativas adequadas ao estado atual da tecnologia para proteger os dados contra alteração, perda, tratamento ou acesso não autorizado, e garantimos a sua confidencialidade.",
      "Nenhuma transmissão pela Internet é totalmente segura. Recomendamos que não envie dados pessoais a partir de redes públicas ou abertas.",
    ],
  },
  {
    id: "direitos",
    title: "Exercício dos direitos",
    paragraphs: [
      "Pode, a qualquer momento, exercer os direitos de acesso, retificação, apagamento, limitação do tratamento, portabilidade e oposição, bem como retirar o consentimento.",
      "Para isso, envie um pedido escrito para a morada ou o email do responsável pelo tratamento, indicados acima. Respondemos no prazo de um mês.",
      "Tem ainda o direito de apresentar reclamação à Comissão Nacional de Proteção de Dados (CNPD), em www.cnpd.pt.",
    ],
  },
  {
    id: "cookies",
    title: "Cookies",
    paragraphs: [
      "Usamos apenas os cookies estritamente necessários ao funcionamento da plataforma, como os de sessão e de segurança, que não precisam de consentimento. Não usamos cookies de publicidade.",
      "Se passarmos a usar cookies de análise ou de marketing, pediremos antes o seu consentimento e atualizaremos esta política.",
    ],
  },
];

export const privacyPolicy = {
  version: "1.0",
  /** Data da última atualização, "aaaa-mm-dd". */
  updatedAt: "2026-11-29",
  sections,
};
