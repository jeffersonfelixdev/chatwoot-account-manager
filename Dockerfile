# Use a imagem oficial do Node.js baseada em Debian (slim para menor tamanho)
# A versão 24 foi detectada no seu arquivo .nvmrc
FROM node:24-slim

# Define o diretório de trabalho dentro do container
WORKDIR /usr/src/app

# Copia os arquivos de definição de dependências
COPY package*.json ./

# Instala as dependências de produção
RUN npm install --omit=dev

# Copia o restante dos arquivos da aplicação
COPY . .

# Expõe a porta que a aplicação utiliza (padrão 3000 ou via variável de ambiente)
EXPOSE 3000

# Comando para iniciar a aplicação
CMD [ "npm", "start" ]
