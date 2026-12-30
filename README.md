# JARVIS IA

Assistente inteligente multiplataforma, com interface responsiva, conversa com IA e recursos de voz do navegador.

## Funcionalidades implementadas

- Interface adaptável para celular e computador.
- Chat conectado ao endpoint de servidor `/api/chat`.
- Integração com Vercel AI Gateway usando chave somente no servidor.
- Histórico local no navegador (não sincronizado entre dispositivos).
- Reconhecimento de voz quando suportado pelo navegador.
- Leitura das respostas em voz alta pelo mecanismo do dispositivo.
- Manifesto PWA para instalação em dispositivos compatíveis.
- Limite básico de solicitações por instância e validação de mensagens.

## Configuração

1. Crie uma chave no painel do Vercel AI Gateway.
2. Configure as variáveis no ambiente de hospedagem:
   - `AI_GATEWAY_API_KEY`: sua chave privada.
   - `JARVIS_MODEL`: identificador de um modelo atualmente disponível no AI Gateway.
3. Nunca publique a chave no GitHub, no frontend ou em capturas de tela.
4. Faça um novo deploy depois de salvar as variáveis.

O arquivo `.env.example` documenta os nomes das variáveis. Para desenvolvimento local, copie-o para `.env.local` e preencha os valores sem enviar esse arquivo ao Git.

## Executar localmente

```bash
npm install
npm run dev
```

Abra http://localhost:3000.

## Observações importantes

- Sem as duas variáveis de ambiente, o chat informa que a integração precisa ser configurada.
- O reconhecimento de voz depende do suporte e das permissões do navegador. O áudio pode ser processado pelo próprio navegador/serviço de reconhecimento.
- O histórico fica somente no armazenamento local do navegador e não é sincronizado.
- O limitador de requisições em memória é uma proteção básica por instância, não substitui rate limiting distribuído, autenticação ou controles de custo em produção.
- A instalação PWA depende do navegador e da hospedagem HTTPS.

## Próximas melhorias

- Rate limiting distribuído e autenticação.
- Sincronização protegida de histórico entre dispositivos.
- Voz em tempo real e seleção de vozes.
- Configurações reais, acessibilidade e testes automatizados.
