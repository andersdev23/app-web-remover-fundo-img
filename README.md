# Recorte

Aplicação React para remover o fundo de imagens no navegador. Aceita JPG, PNG e WebP de até 20 MB e exporta um PNG transparente.

## Executar localmente

```bash
npm install
npm run dev
```

Abra o endereço exibido no terminal. Para gerar a versão de produção, execute `npm run build`.

## Usar

Escolha **Mais detalhes** para priorizar o recorte ou **Mais rápido** para baixar um modelo menor, que pode perder detalhes. Na primeira utilização de cada modo, é necessário baixar os arquivos do modelo. A duração depende da imagem e do dispositivo; quando disponível, o aplicativo tenta usar a GPU e retorna à CPU se necessário.

O recorte automático pode remover partes do objeto quando sua cor é semelhante à do fundo. Revise o resultado, principalmente em imagens de produtos claros sobre fundo claro. Se o resultado estiver vazio ou quase invisível, o aplicativo tentará novamente pela CPU ou informará que não conseguiu identificar o objeto.

Depois do processamento, use **Recuperar** ou **Apagar** para corrigir o recorte. Ajuste o tamanho do pincel, especialmente nas bordas: recuperar também pode trazer o fundo original de volta. É possível desfazer o último traço. A imagem processada permanece no navegador.

O botão no cabeçalho alterna entre os temas claro e escuro e guarda a preferência neste navegador.

## Publicar na Vercel

Importe o repositório na Vercel. O projeto usa o framework Vite, o comando de build `npm run build` e a pasta de saída `dist`. A Vercel instala as dependências automaticamente.

## Testes

Execute `npm test` para verificar a detecção de resultados vazios e a tentativa alternativa de processamento.
