// Conteúdo comercial da Callibra Paraná que não é dado pessoal nem preço:
// catálogo de produtos (edição dez/2026), matriz de oferta por segmento e roteiros do manual de operação.
// Preços, custos e contatos NÃO ficam aqui (o repositório é público): entram pela tela Importar.

export const CATEGORIAS = ['Pesagem', 'Amostragem', 'Homogeneização e divisão', 'Peneiramento e granulometria', 'Contagem e análise', 'Apoio e segurança', 'Laboratório'];

// Itens do catálogo. "casa" reconhece o nome do produto na tabela de preços.
export const CATALOGO = [
  { nome: 'Balança analítica UA 220/0,0001', cat: 'Pesagem', casa: /UA\s*220/, desc: 'Pesagem de pequenas amostras em laboratório, com câmara de vidro. 220 g · divisão 0,0001 g · prato 90 mm · LCD iluminado · tara · 210 × 350 × 280 mm.' },
  { nome: 'Balança semianalítica UA 420/0,001', cat: 'Pesagem', casa: /UA\s*420/, desc: 'Rotinas de laboratório e produção com leitura em miligramas. 420 g · divisão 0,001 g · prato 110 mm · câmara de vidro · 210 × 350 × 280 mm.' },
  { nome: 'Balança semianalítica UA 5100K', cat: 'Pesagem', casa: /UA\s*5100/, desc: 'Bancada para laboratório e produção. 5.100 g / 0,01 g · plataforma 180 × 180 mm · tara e contagem de peças · saída serial RS232 · 205 × 340 × 105 mm.' },
  { nome: 'Balança semianalítica UA 5200/0,01', cat: 'Pesagem', casa: /UA\s*5200/, desc: 'Bancada para pesagem de amostras. 5.200 g · divisão 0,01 g · plataforma 180 × 180 mm · LCD iluminado · tara.' },
  { nome: 'Balança semianalítica UA 310/0,001', cat: 'Pesagem', casa: /UA\s*310/, desc: 'Balança semianalítica 310 g com divisão de 0,001 g para laboratório.' },
  { nome: 'Balança semianalítica UD 1500/0,1', cat: 'Pesagem', casa: /UD\s*1500/, desc: 'Pesagem de amostras e determinação de impurezas em laboratórios e no agronegócio. 1.500 g · divisão 0,1 g · prato 120 mm · teclas Tara e Envia · 210 × 230 × 100 mm.' },
  { nome: 'Balança digital 5 kg', cat: 'Pesagem', casa: /UC\s*5000/, desc: 'Compacta para o dia a dia e regulagem de plantadeiras. 5 kg / 1 g · prato inox 130 × 130 mm · LCD 5 dígitos · 3 pilhas AAA · 150 × 180 × 42 mm.' },
  { nome: 'Mini balança 2 kg', cat: 'Pesagem', casa: /MINI BALAN/, desc: 'Balança compacta de 2 kg.' },
  { nome: 'Calador graneleiro em inox 2,10 m', cat: 'Amostragem', casa: /CALADOR GRANELEIRO(?!\s*1)/, desc: 'Coleta em caminhões ou vagões. Aço inox 304 · 2.100 mm × 38,10 mm (1½ pol.) · 14 câmaras em 3 estágios · câmaras de 80 mm · T com luvas de borracha · 6,50 kg.' },
  { nome: 'Calador graneleiro 1,20 m', cat: 'Amostragem', casa: /CALADOR GRANELEIRO\s*1/, desc: 'Calador graneleiro de 1,20 m para coleta de amostras de grãos.' },
  { nome: 'Calador para fertilizantes e sementes', cat: 'Amostragem', casa: /CALADOR FERT/, desc: 'Coleta em sacarias ou big bags. Aço inox 304 · 950 mm e 1.200 mm · 25,40 mm (1 pol.) · 6 câmaras em um estágio · cabo PEAD branco. Há versão em PVC.' },
  { nome: 'Calador para sacaria 40 e 50 cm', cat: 'Amostragem', casa: /CALADOR SACARIA/, desc: 'Retirada manual de amostras em sacarias. 400 mm e 500 mm · 22,22 mm (⅞ pol.) e 25,40 mm (1 pol.) · aço inox ou galvanizado · ponta soldada.' },
  { nome: 'Calador RAS', cat: 'Amostragem', casa: /CALADOR RAS/, desc: 'Calador RAS (modelos B e C) para amostragem.' },
  { nome: 'Concha de amostragem', cat: 'Amostragem', casa: /CONCHA/, desc: 'Manuseio de grãos, sementes e cereais em mesas de classificação e no recebimento. Plástico cinza · capacidade aproximada de 500 g.' },
  { nome: 'Homogeneizador Boerner 3,5 kg', cat: 'Homogeneização e divisão', casa: /HOMOGENIZADOR\s*3/, desc: 'Homogeneização e divisão por gravidade, saída em duas frações. 3,5 kg · 3 cones e 28 canais · aço carbono com pintura epóxi · 730 mm / 360 mm · 8 kg.' },
  { nome: 'Homogeneizador Boerner 20 kg', cat: 'Homogeneização e divisão', casa: /HOMOGENIZADOR\s*20/, desc: 'Amostras de maior volume. Até 20 kg · 3 cones e 28 canais · aço carbono, pintura eletrostática cinza · 1.150 mm / 360 mm · 15 kg.' },
  { nome: 'Quarteador de cereais', cat: 'Homogeneização e divisão', casa: /QUARTEADOR (INOX|16X)/, desc: 'Divisão de amostras de grãos, sementes e granulados. 16 canais de 18 mm ou 30 mm · aço inox · acompanha 3 bandejas.' },
  { nome: 'Quarteador multicanais', cat: 'Homogeneização e divisão', casa: /QUARTEADOR MULTI/, desc: 'Redução de amostras por divisores em cascata, com moega para até 20 kg (soja e milho) e bandeja inferior.' },
  { nome: 'Peneira granulométrica para farelo', cat: 'Peneiramento e granulometria', casa: /GRANUMEL|GRANULOM[EÉ]TRICA/, desc: 'Separação de partículas por tamanho para análise granulométrica de farelo. Aço inox · aberturas 2,800 mm e 0,850 mm · peneiras e fundo coletor.' },
  { nome: 'Peneiras para milho: medidas especiais', cat: 'Peneiramento e granulometria', casa: /PENEIRA.*(N[º°]?\s*19|N[º°]?\s*21)/, desc: 'Peneiramento manual de milho. Nº 19 (7,541 mm) e nº 21 (8,334 mm) · bordas plásticas · chapa galvanizada.' },
  { nome: 'Peneiras redondas em alumínio', cat: 'Peneiramento e granulometria', casa: /PENEIRA ALUM|FUNDO DE PENEIRAS ALUM/, desc: 'Aro de alumínio, chapa perfurada galvanizada, encaixe sobre o fundo. 300 mm de diâmetro · 45 mm de altura · 375 g. Aberturas: 1,0 · 1,5 · 1,6 · 2,0 · 2,2 · 2,5 · 3,0 · 3,25 · 3,5 · 4,0 · 4,5 · 4,76 · 5,0 · 5,5 · 6,0 · 7,0 · 7,5 · 8,0 mm e 1,0 × 22 mm (oblonga).' },
  { nome: 'Peneiras redondas em plástico', cat: 'Peneiramento e granulometria', casa: /PENEIRA (PLASTICO REDONDA|FUNDO RED)/, desc: 'Separação de impurezas e classificação de grãos e sementes. Aro plástico / chapa galvanizada · 300 mm (290 mm interno) · peneira 50 mm / 426 g · fundo 60 mm / 266 g · amostra recomendada 500 g.' },
  { nome: 'Peneira plástica 20 × 30', cat: 'Peneiramento e granulometria', casa: /PENEIRA PLASTICO 20|FUNDO PENEIRA PLASTICO/, desc: 'Peneira retangular 20 × 30 com borda plástica. Uso por abertura: 2,50 e 3,50 mm milho · 3,00 e 5,00 mm milho e soja · 2,20 mm sorgo · 1,00 mm gergelim · 4 × 22 mm bandinha de soja. Há fundo 20 × 30.' },
  { nome: 'Jogo de peneiras tipo Penn State', cat: 'Peneiramento e granulometria', casa: /PENN/, desc: 'Tamanho de partículas de forragens e rações completas. 3 peneiras (19, 8 e 4 mm) e fundo fechado · bordas em madeira · chapas perfuradas.' },
  { nome: 'Medidor granulométrico de fertilizantes', cat: 'Peneiramento e granulometria', casa: /KIT GRANULOMETRIA|MEDIDOR GRANUL/, desc: 'Avaliação visual da distribuição de partículas de fertilizantes granulados. Aberturas 4,0 / 2,8 / 2,0 / 1,4 / 1,0 mm · 14,2 × 4,9 × 9,8 cm · 304 g · portátil.' },
  { nome: 'Tabuleiro contador de canola', cat: 'Contagem e análise', casa: /TABULEIRO CANOLA/, desc: 'Contagem de sementes de canola. 100 orifícios · aço inox · 200 × 50 mm.' },
  { nome: 'Tabuleiro contador: 50 orifícios', cat: 'Contagem e análise', casa: /TABULEIRO DE GRAOS 50/, desc: 'Separação e contagem de sementes. 50 orifícios · 9,00 mm (soja) ou 13,0 mm (milho).' },
  { nome: 'Tabuleiro contador: 100 orifícios', cat: 'Contagem e análise', casa: /TABULEIRO DE GRAOS 100|TABULEIRO MILHO/, desc: 'Contagem de sementes em lotes de 100. Orifícios de 9,00 mm (soja) ou 13,0 mm (milho).' },
  { nome: 'Tabuleiro contador para algodão', cat: 'Contagem e análise', casa: /TABULEIRO ALGOD/, desc: 'Contagem de sementes de algodão. 100 orifícios.' },
  { nome: 'Paquímetro digital 150 mm', cat: 'Contagem e análise', casa: /PAQUIMETRO/, desc: 'Medidas internas, externas, profundidades e ressaltos. Até 150 mm · aço inox · visor digital.' },
  { nome: 'Pinça de aço inox curva', cat: 'Contagem e análise', casa: /PIN[ÇC]A/, desc: 'Manuseio e separação de grãos e pequenas partículas. Ponta curva · aço inox polido · 155 × 7,5 mm · 30 g.' },
  { nome: 'Alicate de cortar grãos Trapp', cat: 'Contagem e análise', casa: /ALICATE TRA/, desc: 'Corte de sementes e grãos para inspeção. Lâmina inox · cabo de polipropileno e fibra de vidro · trava de segurança · 15,2 cm.' },
  { nome: 'Alicate de cortar grãos', cat: 'Contagem e análise', casa: /ALICATE COM TRAVA/, desc: 'Corte de grãos e sementes na preparação de amostras. Lâmina inox · trava de segurança · 15,2 cm · cabos preto e vermelho.' },
  { nome: 'Detector de 4 gases DG-500', cat: 'Apoio e segurança', casa: /DG\s*500 COM|DETECTOR.*DG/, desc: 'Monitor portátil de O₂, CO, gases combustíveis e H₂S. Alarmes visual, vibratório e sonoro · IP66 · display amplo.' },
  { nome: 'Detector de 4 gases MAX XT II', cat: 'Apoio e segurança', casa: /MAX XT/, desc: 'O₂, CO, combustíveis e H₂S com bomba motorizada integrada para amostragem à distância. LCD · autoteste · alarmes sonoros e visuais.' },
  { nome: 'Detector de 4 gases MicroClip XL', cat: 'Apoio e segurança', casa: /MICROCLIP/, desc: 'O₂, CO, combustíveis e H₂S. LCD alfanumérico · capa contra impactos · autoteste completo.' },
  { nome: 'Kit de amostragem de gases KBG-100', cat: 'Apoio e segurança', casa: /BOMBA DE GA|KBG/, desc: 'Bomba para amostragem de gases para DG-500 / EXP-1000. Mangueira extensora, tubo, filtro de algodão, coletor e maleta.' },
  { nome: 'Rádio UHF Baofeng BF-777S', cat: 'Apoio e segurança', casa: /BAOFENG|R[AÁ]DIO/, desc: 'Kit com 2 rádios de 16 canais, baterias de 1.500 mAh, bases USB, antenas, alças, clipes e fones.' },
  { nome: 'Luminária de mesa articulável', cat: 'Apoio e segurança', casa: /LUMINARIA/, desc: 'Iluminação da mesa de classificação. Base 360° · cabeça 180° · articulação 135° · cabo 1,70 m · garra multifunção. Há versão com lupa e LED.' },
  { nome: 'Máquina portátil de costura', cat: 'Apoio e segurança', casa: /COSTURA/, desc: 'Fechamento de sacos de grãos e rações. Ponto corrente · 1 agulha e 1 fio · 1.750 rpm · 5,5 kg · 220 V.' },
  { nome: 'Mini impressora térmica M250', cat: 'Apoio e segurança', casa: /IMPRESSORA|BOBINA/, desc: 'Impressora portátil Bluetooth para Android e iOS. 104,3 × 77,6 × 52,1 mm · acompanha cabo USB e manual.' },
  { nome: 'Liquidificador e micropipeta', cat: 'Laboratório', casa: /LIQUIDIFICADOR|PIPETA/, desc: '' },
];

// Matriz de oferta por segmento (hipóteses a confirmar com o cliente, não catálogo vigente).
export const SEGMENTOS = [
  ['Sementes e melhoramento', 'Tabuleiros contadores de sementes; balanças de precisão; peneiras', 'Pinças; homogeneizadores; caladores de amostragem', 'Quais culturas e protocolos de contagem, pureza e amostragem utilizam?', 'Laboratório / UBS / qualidade'],
  ['Armazenagem e comércio de grãos', 'Caladores; homogeneizadores Boerner; peneiras para classificação de grãos', 'Balanças; concha de amostragem; alicate de cortar grãos', 'Quais grãos recebem e como é feita a amostragem e classificação?', 'Recepção / classificação / qualidade'],
  ['Cooperativas e agropecuária', 'Caladores; balanças; peneiras para classificação', 'Homogeneizadores; tabuleiros contadores (se houver UBS)', 'A unidade possui recebimento de grãos, UBS ou laboratório?', 'Compras industriais / recepção / UBS'],
  ['Arroz, feijão e outros beneficiados', 'Balanças de precisão; peneiras; instrumentos de amostragem', 'Homogeneizadores; pinças', 'Qual produto é beneficiado e quais critérios de classificação usam?', 'Beneficiamento / laboratório / qualidade'],
  ['Laboratórios e controle de qualidade', 'Balanças analíticas e semianalíticas; pinças; peneiras conforme ensaio', 'Homogeneizadores; tabuleiros (se análise de sementes)', 'Quais análises realizam e quais resoluções, capacidades e malhas precisam?', 'Responsável técnico / laboratório'],
  ['Nutrição animal e rações', 'Peneiras granulométricas para farelo; jogo Penn State conforme aplicação; balanças', 'Caladores; conchas; homogeneizadores', 'Recebem matérias-primas a granel? Avaliam granulometria e uniformidade?', 'Qualidade / laboratório / recebimento'],
  ['Fertilizantes e insumos', 'Medidor granulométrico de fertilizantes; balanças; peneiras conforme ensaio', 'Conchas de amostragem; paquímetro digital', 'Avaliam granulometria, tamanho ou uniformidade dos fertilizantes?', 'Controle de qualidade / laboratório / compras'],
  ['Café', 'Balanças de precisão; instrumentos de amostragem', 'Peneiras adequadas à classificação de café, se disponíveis; homogeneizadores compatíveis', 'Quais métodos e padrões de classificação de café são utilizados?', 'Classificação / armazém / qualidade'],
  ['Moagem e processamento industrial', 'Peneiras granulométricas; balanças; caladores', 'Homogeneizadores; conchas de amostragem', 'Qual matéria-prima recebem e quais granulometrias controlam?', 'Recepção / laboratório / qualidade'],
  ['Classificação, inspeção e certificação', 'Balanças; peneiras para classificação; homogeneizadores Boerner; caladores', 'Alicate de cortar grãos; pinças; tabuleiros conforme cultura', 'Quais produtos classificam e quais critérios de análise seguem?', 'Responsável técnico / classificação'],
  ['Pesquisa e ensino', 'Balanças analíticas e semianalíticas; instrumentos de amostragem conforme pesquisa', 'Peneiras; pinças; tabuleiros conforme método', 'Quais ensaios, projetos e especificações de equipamentos são necessários?', 'Laboratório / compras institucionais'],
  ['Não identificado', 'A definir após qualificação', 'Não ofertar modelo específico antes de confirmar aplicação', 'Qual é a atividade da unidade e quem responde por compras ou controle de qualidade?', 'Recepção / setor responsável'],
];

// Ordem de abordagem do CRM (canal, não empresa).
export const ORDENS = [
  ['1', '1 — compras', 'Verificar se compra equipamentos; apresentar a linha pertinente.'],
  ['2', '2 — fornecedores', 'Consultar requisitos e cadastrar a Callibra quando aplicável.'],
  ['3', '3 — técnico', 'Confirmar responsável por laboratório, classificação ou qualidade.'],
  ['4', '4 — operação', 'Identificar a unidade e pedir encaminhamento técnico/compras.'],
  ['5', '5 — encaminhamento', 'Buscar o setor certo sem insistência ou duplicar abordagem.'],
  ['P', 'P — revisar antes', 'Resolver titularidade, localização ou pertinência antes do contato.'],
];

export const STATUS = [
  ['Não abordado', 'Nenhum contato iniciado.'],
  ['Revisar antes', 'Titularidade, unidade, localização ou pertinência incerta.'],
  ['Contato iniciado', 'Abordagem realizada; ainda sem qualificação.'],
  ['Qualificado', 'Aplicação/setor e necessidade preliminar identificados.'],
  ['Orçamento enviado', 'Proposta registrada e enviada.'],
  ['Negociação', 'Cliente avaliando condições ou ajustes.'],
  ['Cliente ativo', 'Compra confirmada ou relacionamento ativo comprovado.'],
  ['Sem interesse', 'Não há demanda atual; só retomar se apropriado e autorizado.'],
  ['Não contatar', 'Recusa ou pedido de interrupção; impedir novas abordagens.'],
];

// Roteiros do manual de operação comercial. {meu_nome} vira o seu nome; [colchetes] são para preencher.
export const ROTEIROS = [
  ['Ligação inicial a um canal institucional', 'Bom dia! Aqui é {meu_nome}, da Callibra Paraná, em Cascavel. Trabalhamos com equipamentos para amostragem, classificação de grãos e controle de qualidade. Gostaria de saber quem atende às compras desses materiais ou quem responde pelo laboratório da unidade de [cidade]. Você consegue me orientar?'],
  ['Pedir autorização para seguir pelo WhatsApp (por telefone ou e-mail)', 'Obrigado pela orientação. Posso enviar uma apresentação breve da Callibra e, quando pertinente, informações de equipamentos e orçamentos pelo WhatsApp? Se preferir, seguimos por e-mail. Qual número devo usar?'],
  ['WhatsApp: depois da autorização registrada', 'Olá, [nome]! Aqui é {meu_nome}, da Callibra Paraná. Conforme combinamos, trabalho com equipamentos para [aplicação da unidade]. Vocês utilizam [família de produto] na rotina? Posso entender o que usam hoje para indicar opções adequadas?'],
  ['WhatsApp: atendimento iniciado pelo cliente', 'Olá, [nome]! Obrigado pelo contato. Sou {meu_nome}, da Callibra Paraná. Para te ajudar com o equipamento certo, me conta qual produto vocês analisam, qual o modelo ou especificação necessária e a quantidade desejada.'],
  ['E-mail institucional: apresentação e encaminhamento', 'Assunto: Equipamentos para [aplicação] — Callibra Paraná\n\nOlá, equipe de [setor], tudo bem?\n\nSou {meu_nome}, da Callibra Paraná, em Cascavel. Atendemos empresas que utilizam equipamentos de amostragem, classificação e controle de qualidade de grãos e sementes.\n\nGostaria de confirmar se vocês atendem à aquisição desse tipo de material. Caso positivo, posso encaminhar uma apresentação direcionada à rotina da unidade. Caso não seja o setor responsável, agradeço uma orientação de contato.\n\nAtenciosamente,\n{meu_nome} | Callibra Paraná | [telefone comercial] | [e-mail comercial]'],
  ['Envio de catálogo solicitado', 'Segue a apresentação da Callibra, conforme solicitado. Para facilitar, separei as famílias de [produtos]. Se você me confirmar [especificação], consigo verificar modelo, disponibilidade e orçamento com a equipe. Qual é o melhor prazo para conversarmos?'],
  ['Envio de orçamento', '[Nome], segue o orçamento [referência] para [produto e quantidade], conforme as especificações conversadas. Incluí as condições de entrega e pagamento confirmadas. Você consegue me dizer se está de acordo com a aplicação? Podemos retornar em [data combinada] para avaliar a proposta?'],
  ['Pedido de aprovação', 'Para avançarmos, preciso confirmar o modelo, quantidade, endereço de entrega e condições com vocês. Se estiver tudo certo, posso alinhar com a Callibra a formalização do pedido?'],
  ['Retorno de proposta', 'Olá, [nome]. Tudo bem? Sobre o orçamento de [produto] que encaminhei, ficou alguma dúvida técnica ou de condição comercial? Se a demanda foi adiada, posso atualizar nosso acompanhamento para a data que fizer sentido para vocês.'],
  ['Encerramento respeitoso', 'Obrigado pelo retorno, [nome]. Vou encerrar este acompanhamento para não insistir. Se surgir necessidade de [equipamento], fico à disposição pelos canais comerciais da Callibra.'],
];

export const OBJECOES = [
  ['Já temos fornecedor.', 'Entendo. Caso precisem de reposição ou comparação técnica no futuro, posso encaminhar uma apresentação quando vocês desejarem?'],
  ['Está caro.', 'Podemos conferir se estamos comparando a mesma capacidade, resolução, malha, garantia e entrega? Vou verificar as opções compatíveis, sem prometer desconto.'],
  ['Não temos orçamento.', 'Compreendo. Existe uma previsão de compra ou reposição? Posso registrar para retornar na data que vocês preferirem.'],
  ['Mande o catálogo.', 'Claro. Qual linha é mais relevante para sua unidade? Assim encaminho o material adequado.'],
  ['Não sou responsável.', 'Obrigado. Qual é o canal institucional do setor responsável, se puder informar?'],
  ['Não tenho interesse.', 'Entendido, obrigado. Não farei novos contatos sobre esta oferta. (Se pedir exclusão, marque "Não contatar".)'],
];

export const CADENCIA = [
  ['D0 — contato inicial', 'Registrar resposta, setor e próximo passo. WhatsApp só com autorização.'],
  ['D+3 a D+5 — sem resposta', 'Um retorno breve pelo canal permitido, quando pertinente.'],
  ['D+8 a D+10 — último retorno', 'Encerrar a tentativa se não houver resposta. Não trocar de canal para insistir.'],
  ['Orçamento enviado', 'Retornar na data acordada, antes do vencimento quando adequado.'],
  ['Após venda/entrega', 'Confirmar recebimento, aplicação e eventual suporte. Recompra somente conforme interesse.'],
];

export const QUALIFICACAO = [
  ['Unidade e responsável', 'Empresa, cidade/UF, setor, nome profissional, ID do canal.'],
  ['Aplicação', 'Cultura, material, tipo de análise, volume, rotina de uso.'],
  ['Especificação', 'Capacidade/resolução da balança; malha e medida da peneira; tipo de amostra; modelo atual; calibração quando aplicável.'],
  ['Demanda', 'Reposição, expansão, manutenção, adequação ou compra inicial; quantidade e urgência.'],
  ['Compra', 'Responsável técnico e aprovador, cadastro de fornecedor, prazo de decisão e entrega.'],
  ['Próximo passo', 'Modelo a confirmar, informação pendente, orçamento, data de retorno autorizada.'],
];

export const PRINCIPIOS = [
  'Vender pela aplicação: entender a rotina técnica antes de sugerir equipamento.',
  'Começar por compras, fornecedores, laboratórios e unidades de recebimento; Paraná primeiro dentro de cada prioridade.',
  'Tratar empresa, unidade e canal separadamente. Não abordar vários números da mesma unidade em paralelo.',
  'WhatsApp comercial só com autorização registrada. Ter o número não é consentimento; nada de disparo em massa.',
  'Confirmar estoque, preço, prazo e especificação com a Callibra antes de prometer. Não inventar descontos, prazos ou exclusividade.',
  'Se o contato recusar, agradecer e marcar "Não contatar".',
];
