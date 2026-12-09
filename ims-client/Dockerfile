FROM node:22-alpine AS build
WORKDIR /app
COPY package.json ./package.json
COPY ims-client/package.json ims-client/package-lock.json ./ims-client/
WORKDIR /app/ims-client
ARG VITE_API_URL=http://localhost:5000/api
ENV VITE_API_URL=$VITE_API_URL
RUN npm ci
COPY ims-client/ ./
RUN npm run build

FROM nginx:1.27-alpine AS runtime
COPY ims-client/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/ims-client/dist /usr/share/nginx/html
EXPOSE 80
