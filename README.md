# Git-CI-CD

App là một trang giỏ hàng nhỏ (Vite, React, TypeScript) trong thư mục `demo`.

| Nhánh | Môi trường | CI | Khi nào deploy |
|---|---|---|---|
| `dev` | dev | Mỗi PR | 16:00 hằng ngày nếu có commit mới, hoặc bấm **Run workflow** |
| `staging` | staging | Mỗi PR | Tự động khi merge |
| `main` | production | Mỗi PR | Sau khi merge và owner duyệt |

Luồng thường: `feature/*` → `dev` → `staging` → `main`. Lỗi gấp: `hotfix/*` → `main`, rồi merge ngược `main` → `staging` → `dev`.

Workflow chính: [`node-js-demo.yml`](.github/workflows/node-js-demo.yml). Mở PR thì chỉ chạy job `ci`. Lần chạy có deploy thì chạy lại `ci` trước, rồi mới đến `deploy`.

Muốn deploy thủ công một môi trường: Actions › CI/CD › **Run workflow**, giữ nguyên nhánh `main`, chọn môi trường ở ô **Environment to deploy** rồi bấm chạy. Workflow tự lấy commit mới nhất của đúng nhánh (`dev`, `staging`, hoặc `main` cho production) và chạy CI trước. Production vẫn chờ owner duyệt.

Lịch 16:00 là `0 9 * * *` vì cron của GitHub tính theo giờ UTC. Lịch chỉ hoạt động khi file workflow đã có trên `main`, và GitHub có thể chạy trễ khi hệ thống bận.

Ba môi trường nằm chung một server EC2, Nginx phục vụ mỗi môi trường ở một cổng:

| Môi trường | Địa chỉ | Thư mục trên server |
|---|---|---|
| dev | `http://<EC2_HOST>:8081` | `/var/www/demo/dev` |
| staging | `http://<EC2_HOST>:8082` | `/var/www/demo/staging` |
| production | `http://<EC2_HOST>:8080` | `/var/www/demo/production` |

Cách này gọn cho buổi demo. Dự án thật nên tách riêng server và khoá SSH cho production, và dùng tên miền kèm HTTPS.

## Chuẩn bị (làm trước buổi học)

1. Dựng server và khai báo khoá theo [hướng dẫn deploy lên EC2](docs/deploy-ec2.md).
2. Settings › Environments: mở `production` (tạo mới nếu chưa có).
   - Required reviewers: chọn owner (bạn). **Thiếu mục này thì production deploy luôn, không chờ duyệt.** Đừng bật "Prevent self-review" nếu bạn tự duyệt.
   - Deployment branches: chỉ cho `main`.
3. Settings › Rules › `protected-2`: kiểm tra Bypass list đang trống. Nếu có "Repository admin", bạn vẫn merge được khi CI đỏ và kịch bản 2 sẽ không chặn bạn.
4. Đưa code đi hết một vòng `dev` → `staging` → `main` và duyệt production. Sau đó vào Actions › CI/CD › **Run workflow**, chọn `dev` để deploy dev, rồi mở cả ba địa chỉ để kiểm tra.
5. Chưa bật "Require status checks". Bạn sẽ bật nó ngay trong kịch bản 2.

Khi merge giữa `dev`, `staging` và `main`, luôn chọn **Create a merge commit**. Squash làm lịch sử các nhánh tách nhau và dễ sinh conflict. Chờ deploy xong rồi mới merge PR tiếp theo.

## Kịch bản demo (khoảng 35 phút)

### 1. Đưa tính năng mới lên dev (5 phút)

```bash
git switch dev && git pull
git switch -c feature/add-cake
```

Thêm một dòng vào `demo/src/products.ts`:

```ts
  { name: 'Cake', price: 4_500 },
```

Giá đúng phải là `45_000`. Đây là lỗi cài sẵn cho kịch bản 5, **đừng nói với người xem**.

Commit, push, mở PR vào `dev`. CI xanh thì merge.

Merge vào `dev` chưa deploy ngay, vì dev chỉ deploy một lần lúc 16:00, để môi trường đứng yên cho mọi người test trong ngày. Để khỏi chờ, vào Actions › CI/CD › **Run workflow**, giữ nguyên nhánh `main`, chọn môi trường `dev` và bấm chạy. Chạy xong thì mở trang dev.

**Người xem thấy:** Cake xuất hiện ở dev, còn staging và production chưa có.

### 2. CI đỏ thì không được merge (8 phút)

Từ `dev` mới nhất, tạo nhánh `feature/free-shipping`. Trong `demo/src/cart.ts`, đổi `>=` thành `>`:

```ts
  return subtotal > FREE_SHIPPING_FROM ? 0 : SHIPPING_FEE
```

1. Mở PR vào `dev`. Job `ci` đỏ ở bước `npm test`. Mở log, tìm test `is free at exactly 200,000`.
2. Chỉ vào nút merge: **vẫn bấm được**. CI mới chỉ báo lỗi, chưa chặn.
3. Settings › Rules › `protected-2`: bật **Require status checks to pass**, thêm check `ci`, lưu.
4. Quay lại PR, tải lại trang: nút merge bị khoá.
5. Sửa lại thành `>=`, push. CI xanh, rồi đóng PR vì code không còn gì thay đổi.

**Người xem thấy:** CI cần đi kèm luật bảo vệ nhánh thì mới chặn được lỗi.

### 3. Đi từ staging lên production (8 phút)

1. Mở PR `dev` → `staging`, merge. Trang staging có Cake.
2. Mở PR `staging` → `main`, merge. Job `deploy` dừng lại chờ duyệt, production vẫn chạy bản cũ.
3. Bấm **Review deployments**, chọn `production`, **Approve and deploy**.

**Người xem thấy:** merge và đưa lên production là hai quyết định khác nhau.

### 4. Đi tắt lên main (3 phút)

Từ `dev`, tạo một nhánh `feature/shortcut`, sửa một chữ bất kỳ rồi mở PR thẳng vào `main`. Job `ci` đỏ ở bước `Check the source branch`. Đóng PR.

**Người xem thấy:** quy trình của team cũng viết được thành code.

### 5. CI xanh nhưng production sai: hotfix (10 phút)

Mở trang production, thêm một Cake vào giỏ: **4,500 VND**. Hỏi người xem vì sao CI không bắt được. Câu trả lời: chưa ai viết test cho giá.

```bash
git switch main && git pull
git switch -c hotfix/cake-price
```

1. Sửa giá Cake thành `45_000`, và thêm test vào cuối `demo/src/cart.test.ts` để lỗi này không lọt lần nữa. Đưa dòng `import` lên đầu file.

   ```ts
   import { products } from './products'

   test('no product is cheaper than 10,000', () => {
     expect(products.filter((product) => product.price < 10_000)).toEqual([])
   })
   ```

2. Mở PR `hotfix/cake-price` → `main`, merge, duyệt production.
3. Merge ngược: PR `main` → `staging`, rồi PR `staging` → `dev`. Quên bước này thì staging và dev vẫn sai giá.

**Người xem thấy:** hotfix đi nhanh hơn nhưng vẫn qua CI và người duyệt. Cần gỡ gấp mà chưa biết sửa thế nào thì tạo nhánh `hotfix/revert-...` rồi dùng `git revert`.

### 6. "Máy em chạy được mà" (làm thêm, 3 phút)

Từ `dev`, tạo nhánh `feature/date`. Thêm dòng này vào `dependencies` trong `demo/package.json`, **không** chạy `npm install`:

```json
    "dayjs": "^1.11.13",
```

Mở PR vào `dev`. Job `ci` đỏ ở bước `npm ci`, vì `package-lock.json` không khớp. Đây là lỗi hay gặp khi quên commit file lock.

## Khi demo trục trặc

| Hiện tượng | Cách xử lý |
|---|---|
| `Set up SSH` đỏ | Thiếu variable hoặc secret, tên bị thiếu nằm ngay trong log |
| `Copy the build` báo `Permission denied (publickey)` | Kiểm tra `EC2_SSH_KEY` và file `authorized_keys` của user `deploy` |
| `Copy the build` báo `Host key verification failed` | `EC2_KNOWN_HOSTS` sai, hoặc IP server đã đổi |
| `Copy the build` hoặc `Check that the new version is live` bị timeout | Kiểm tra security group và địa chỉ `EC2_HOST` |
| Production deploy mà không hỏi | Environment `production` chưa có Required reviewers |
| `deploy` báo nhánh không được phép | Kiểm tra Deployment branches của environment. Đừng giới hạn `dev` ở nhánh `dev`, vì lần chạy theo lịch xuất phát từ `main` |
| Không tìm thấy check `ci` để chọn | Check chỉ hiện sau khi đã chạy ít nhất một lần, gõ đúng `ci` |
| Không thấy nút **Run workflow** hoặc ô chọn môi trường | File workflow mới chưa có trên `main` |
| Trang vẫn hiện bản cũ | Tải lại bằng Ctrl+Shift+R, so mã Version ở chân trang với commit |
| Muốn chạy lại từ đầu | Đưa `products.ts` và `cart.test.ts` về như cũ qua một PR vào `dev`, promote lên `main`, rồi gỡ "Require status checks" |

## Chạy ở máy

```bash
cd demo
npm ci
npm run dev
npm run lint && npm test && npm run build
```
