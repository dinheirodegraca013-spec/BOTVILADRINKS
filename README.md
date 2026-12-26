# Vila Drinks Automation

Painel para Vercel Functions e Supabase. Interface responsiva em português, campanhas, flyers, contatos com autorização, fluxos de mensagens, fila de Instagram com janela de 48 horas e gestão de eventos com lista VIP e check-in. O projeto usa JavaScript nativo.

## Estado e limites

A fila envia somente para contatos cadastrados com autorização documentada e mensagem recebida pelo Instagram nas últimas 24 horas. A elegibilidade é conferida novamente no momento do envio. A Meta pode impor outras limitações. Contatos que perderem a janela são ignorados. O flyer tem prioridade sobre o texto quando ambos estão presentes. Não há importação ou envio para todos os seguidores. A API não fornece essa lista para disparos.

O webhook recebe mensagens do Instagram, Facebook e WhatsApp quando configurado. A automação real de palavras-chave e etapas está implementada para mensagens recebidas do Instagram, incluindo boas-vindas na primeira conversa. Comentários e stories podem ser simulados no painel, mas o envio automático de respostas privadas a comentários ainda não está implementado. Facebook permite resposta manual de texto em janela válida. WhatsApp permite envio individual de um modelo aprovado, com consentimento registrado. O modelo deve ser estático, sem parâmetros de corpo. Um cabeçalho de imagem pode ser configurado. A aba Eventos/VIP cria eventos, registra RSVP, evita duplicidade e registra check-in. Não há integração de IA. O sistema ainda depende de configuração e aprovação da Meta para testes reais de envio.

## Instalação

1. No projeto Supabase dedicado, execute `sql/schema.sql` no SQL Editor. Revise antes de executar se o banco já contiver tabelas com esses nomes.
2. Crie o usuário da equipe em Authentication → Users. Adicione o UUID dele a `public.vila_admins` pelo SQL Editor. Usuários sem essa linha não acessam os dados.
3. Na Vercel configure `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY` com os valores do projeto. Configure `SUPABASE_SERVICE_ROLE_KEY` somente como segredo do servidor. O webhook e o worker precisam dela. Nunca publique essa chave no GitHub.
4. Implante a raiz do repositório na Vercel. O painel abre na rota / e as funções em /api.
5. Crie um aplicativo Meta com as contas e permissões necessárias. Configure `META_VERIFY_TOKEN`, `META_APP_SECRET`, `META_INSTAGRAM_USER_ID`, `META_INSTAGRAM_ACCESS_TOKEN`, `META_GRAPH_VERSION` e, para WhatsApp/Facebook recebidos, os IDs correspondentes. Use Instagram Login para a integração de envio implementada. Para Facebook, configure META_FACEBOOK_PAGE_ACCESS_TOKEN. Para WhatsApp, configure META_WHATSAPP_PHONE_NUMBER_ID, META_WHATSAPP_ACCESS_TOKEN, META_WHATSAPP_TEMPLATE_NAME e META_WHATSAPP_TEMPLATE_LANGUAGE. Se o modelo aprovado exigir cabeçalho de imagem, configure META_WHATSAPP_TEMPLATE_IMAGE=true. A versão Graph deve ser uma versão suportada pelo aplicativo.
6. Configure o callback HTTPS /api/meta na Meta. A URL precisa estar acessível à Meta sem autenticação Vercel. Verifique a proteção de deployment e use uma configuração de acesso adequada ao webhook mantendo a autenticação do painel e a validação de assinatura. Assine os campos de mensagens necessários. Solicite revisão do aplicativo quando aplicável.
7. Mantenha `META_SEND_ENABLED=false` e `META_AUTOMATION_ENABLED=false` durante testes. Ative envios somente após testar com uma conta autorizada. A automação de mensagens requer ambas as variáveis em `true`.
8. Para a fila, configure `CRON_SECRET` aleatório na Vercel e no Vault do Supabase como `vila_cron_secret`. Salve a URL HTTPS do worker no Vault como `vila_worker_url`. Habilite pg_cron e pg_net e execute `sql/schedule.sql`. A fila só envia quando `META_SEND_ENABLED=true`. Ajuste o agendamento conforme sua necessidade e limites do plano.
9. Para eventos, use a aba `Eventos/VIP`. Publique o evento, registre convidados e use o botão de check-in na entrada. Os registros ficam em `vila_events` e `vila_rsvps`.

## Uso

Cadastre contatos e registre a origem do consentimento. Crie uma campanha Instagram com texto ou flyer e prepare a fila de 48 horas. O sistema seleciona somente contatos autorizados que tenham uma mensagem recente registrada pelo webhook. A programação pode começar no horário informado. A fila registra resultados e não repete automaticamente tentativas de resultado incerto. Consulte os registros no Supabase antes de repetir uma tentativa.

Os flyers são armazenados em um bucket público para que a Meta possa acessá-los. Envie apenas materiais destinados à divulgação pública. Proteja as chaves, limite o acesso administrativo e defina uma política de retenção dos dados.

## Testes locais

Execute `npm test` com Node.js 22 ou superior. Para testar as funções HTTP localmente, use Vercel CLI com as variáveis de ambiente de um projeto de desenvolvimento. Os testes automatizados cobrem lógica e validação de assinatura, sem acesso à Meta ou ao Supabase.
