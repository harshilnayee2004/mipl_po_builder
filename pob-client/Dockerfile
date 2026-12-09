FROM node:22-alpine AS build
WORKDIR /app
COPY package.json ./package.json
COPY pob-client/package.json pob-client/package-lock.json ./pob-client/
WORKDIR /app/pob-client
ARG VITE_API_URL=http://localhost:5000/api
ENV VITE_API_URL=$VITE_API_URL
RUN npm ci
COPY pob-client/ ./
RUN npm run build

FROM nginx:1.27-alpine AS runtime
COPY pob-client/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/pob-client/dist /usr/share/nginx/html
EXPOSE 80
