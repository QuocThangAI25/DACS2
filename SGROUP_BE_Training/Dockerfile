# Backend Express – chạy trong Docker
# Dùng bản Debian "slim" (không dùng alpine) để thư viện xử lý ảnh sharp và bcrypt có sẵn bản dựng sẵn.
FROM node:22-slim

WORKDIR /app
ENV NODE_ENV=production

# Cài thư viện trước để Docker cache lại, lần build sau nhanh hơn khi chỉ sửa code
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY index.js ./
COPY src ./src
COPY scripts ./scripts
COPY database ./database

# Không chạy bằng quyền root
USER node
EXPOSE 3000
CMD ["node", "index.js"]
