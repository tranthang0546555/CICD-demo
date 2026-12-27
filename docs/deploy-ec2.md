# Deploy từ GitHub lên VPS/EC2

Tài liệu này có hai phần: [cách hoạt động](#phần-1-cách-hoạt-động) để trình bày, và [các bước cài đặt](#phần-2-cài-đặt) với lệnh cho Ubuntu và Amazon Linux. Cách làm giống nhau với mọi VPS chạy Linux. Riêng security group và Elastic IP là tên gọi của AWS.

## Phần 1. Cách hoạt động

### Toàn cảnh

```mermaid
flowchart LR
  dev[Dev merge code] --> gh[GitHub]
  subgraph runner["Runner: máy tạm của GitHub"]
    ci["Job ci: lint, test, build"] --> deploy["Job deploy"]
  end
  gh --> ci
  deploy -- "SSH cổng 22: rsync chép file" --> folder
  subgraph ec2[EC2]
    folder["/var/www/demo/..."] --> nginx["Nginx 8080, 8081, 8082"]
  end
  user[Người dùng] -- HTTP --> nginx
```

1. Có người merge code, bấm **Run workflow**, hoặc đến giờ chạy theo lịch.
2. GitHub mượn một máy Linux trống, gọi là **runner**, để chạy workflow.
3. Job `ci` lấy code về, chạy lint, test, rồi build ra thư mục `dist` chỉ gồm HTML, CSS và JavaScript.
4. Job `deploy` nhận đúng bản `dist` đã test, mở kết nối SSH tới EC2 và chép file vào thư mục của môi trường.
5. Nginx trên EC2 đọc file trong thư mục đó và trả về cho trình duyệt.
6. Job `deploy` gọi thử trang web. Mã commit trên trang trùng với bản vừa chép thì job mới xanh.

**Điểm mấu chốt:** runner chủ động kết nối tới EC2, EC2 không gọi về GitHub. Vì vậy EC2 không cần biết repo nằm ở đâu, không cần cài Git hay Node, và không giữ mã nguồn.

### Dùng những kỹ thuật gì

| Kỹ thuật | Vai trò |
|---|---|
| **GitHub Actions** | Chạy các bước trong [`node-js-demo.yml`](../.github/workflows/node-js-demo.yml) khi có sự kiện |
| **Artifact** | Chuyển thư mục `dist` từ job `ci` sang job `deploy`, vì hai job là hai máy khác nhau |
| **SSH** | Đường kết nối được mã hoá giữa runner và EC2 |
| **Cặp khoá ed25519** | Thay cho mật khẩu: khoá riêng nằm ở GitHub, khoá công khai nằm ở EC2 |
| **known_hosts** | Giúp runner nhận ra đúng server của mình |
| **rsync** | Chép file qua SSH, chỉ gửi phần khác nhau và xoá file cũ không còn dùng |
| **Nginx** | Web server, mỗi môi trường một cổng và một thư mục |
| **Security group** | Tường lửa của AWS, quyết định cổng nào được mở |
| **Secrets và variables** | Giữ khoá và địa chỉ server bên ngoài mã nguồn |
| **Environment** | Buộc production chờ người duyệt |

### Vì sao GitHub và EC2 giao tiếp được

Phải đủ bốn điều kiện. Thiếu điều kiện nào thì hỏng ở đúng chỗ đó:

| Điều kiện | Nhờ đâu | Khi thiếu, log báo |
|---|---|---|
| 1. **Có đường đi tới server** | EC2 có IP công khai, security group mở cổng 22 | `Connection timed out` |
| 2. **Có chương trình đang nghe** | `sshd` nghe ở cổng 22 | `Connection refused` |
| 3. **Runner tin server** | `EC2_KNOWN_HOSTS` khớp với khoá của server | `Host key verification failed` |
| 4. **Server tin runner** | `EC2_SSH_KEY` khớp với `authorized_keys` | `Permission denied (publickey)` |

Có thể ví như giao hàng tới một toà nhà: phải có địa chỉ và cổng mở (1), có lễ tân trực (2), người giao kiểm tra đúng toà nhà (3), và lễ tân kiểm tra thẻ của người giao (4).

### Hai cặp khoá, hai chiều kiểm tra

| | Chứng minh ai là ai | Khoá riêng nằm ở | Khoá công khai nằm ở |
|---|---|---|---|
| **Khoá deploy** | Runner có quyền vào server | GitHub, secret `EC2_SSH_KEY` | EC2, file `authorized_keys` của user `deploy` |
| **Khoá của server** | Server đúng là server của mình | EC2, thư mục `/etc/ssh` | GitHub, secret `EC2_KNOWN_HOSTS` |

Khoá công khai giống ổ khoá, đưa cho ai cũng được. Khoá riêng giống chìa, chỉ một bên giữ. Khi đăng nhập, runner dùng khoá riêng để **ký** một đoạn dữ liệu, và EC2 dùng khoá công khai để kiểm tra chữ ký. Khoá riêng không bao giờ được gửi qua mạng.

Bỏ qua `known_hosts` thì vẫn kết nối được, nhưng nếu có máy khác giả làm server, runner sẽ chép code sang đó mà không hay biết.

## Phần 2. Cài đặt

### Bước 1. Tạo server và mở cổng

Tạo EC2 bằng Ubuntu 24.04 hoặc Amazon Linux 2023, rồi gắn **Elastic IP** để địa chỉ không đổi khi tắt bật máy. Trong security group, mở:

| Cổng | Nguồn | Lý do |
|---|---|---|
| 22 | `0.0.0.0/0` | Runner của GitHub không có IP cố định. Server chỉ cho đăng nhập bằng khoá |
| 8080, 8081, 8082 | `0.0.0.0/0` | production, dev, staging |

SSH vào server bằng user `ubuntu` (Ubuntu) hoặc `ec2-user` (Amazon Linux). **Các bước 2 đến 5 đều chạy trên server.**

### Bước 2. Cài Nginx, rsync và tạo user `deploy`

Đây là bước duy nhất có lệnh khác nhau giữa hai hệ điều hành.

**Ubuntu**

```bash
sudo apt update && sudo apt install -y nginx rsync curl
sudo adduser --disabled-password --gecos "" deploy
```

**Amazon Linux 2023**

```bash
sudo dnf install -y nginx rsync
sudo useradd -m -s /bin/bash deploy
```

User `deploy` không có quyền `sudo`. Nếu khoá bị lộ, thiệt hại chỉ nằm trong những gì user này ghi được.

### Bước 3. Tạo thư mục cho từng môi trường

```bash
sudo mkdir -p /var/www/demo/{dev,staging,production}
sudo chown -R deploy:deploy /var/www/demo
```

### Bước 4. Cấu hình Nginx

Kiểm tra trước xem ba cổng còn trống không. Lệnh này không in ra gì là tốt:

```bash
sudo ss -ltnp | grep -E ':(8080|8081|8082) '
```

Nếu có chương trình khác đang chiếm cổng, hãy dừng chương trình đó. Muốn dùng cổng khác thì sửa ở cả ba nơi: file Nginx trên server, [`deploy/nginx.conf`](../deploy/nginx.conf) và bước `Choose the environment` trong workflow.

Tạo file cấu hình, nội dung giống [`deploy/nginx.conf`](../deploy/nginx.conf), rồi bật Nginx:

```bash
sudo tee /etc/nginx/conf.d/demo.conf > /dev/null <<'EOF'
server {
    listen 8081;
    root /var/www/demo/dev;
}

server {
    listen 8082;
    root /var/www/demo/staging;
}

server {
    listen 8080;
    root /var/www/demo/production;
}
EOF
sudo nginx -t && sudo systemctl enable nginx && sudo systemctl restart nginx
```

Mở ba địa chỉ lúc này sẽ thấy lỗi 403. Như vậy là đúng, vì thư mục còn trống cho tới lần deploy đầu tiên.

### Bước 5. Tạo khoá deploy

Tạo cặp khoá ngay trên server, rồi chép file khoá công khai cho user `deploy`:

```bash
ssh-keygen -t ed25519 -f ~/deploy_key -N "" -C github-actions
sudo install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
sudo install -m 600 -o deploy -g deploy ~/deploy_key.pub /home/deploy/.ssh/authorized_keys
```

Thử đăng nhập bằng khoá đó. Kết quả đúng là chữ `deploy`:

```bash
ssh -i ~/deploy_key -o StrictHostKeyChecking=accept-new deploy@localhost whoami
```

### Bước 6. Khai báo trên GitHub

Vào repo › Settings › Secrets and variables › Actions, tạo ba giá trị. Mỗi giá trị lấy từ một lệnh chạy trên server:

| Tab | Tên | Lệnh lấy giá trị |
|---|---|---|
| Variables | `EC2_HOST` | `curl -s https://checkip.amazonaws.com` |
| Secrets | `EC2_SSH_KEY` | `cat ~/deploy_key` |
| Secrets | `EC2_KNOWN_HOSTS` | Lệnh bên dưới |

```bash
echo "$(curl -s https://checkip.amazonaws.com) $(cut -d' ' -f1,2 /etc/ssh/ssh_host_ed25519_key.pub)"
```

- `EC2_SSH_KEY`: chép **toàn bộ**, gồm cả dòng `-----BEGIN` và `-----END`.
- `EC2_KNOWN_HOSTS`: chép **cả dòng**, dạng `<IP> ssh-ed25519 AAAA...`, không phải chỉ IP.
- IP ở `EC2_HOST` và `EC2_KNOWN_HOSTS` phải giống hệt nhau, và phải là Elastic IP.

Khai báo xong thì xoá khoá trên server: `rm ~/deploy_key ~/deploy_key.pub`. Không commit khoá riêng vào Git.

Cuối cùng, vào Settings › Environments › `production`, thêm **Required reviewers**. Thiếu mục này thì production deploy luôn, không chờ duyệt. Với gói GitHub Free, Pro và Team, mục này chỉ có ở repo **public**.

### Bước 7. Deploy

| Môi trường | Nhánh | Cổng | Khi nào deploy |
|---|---|---|---|
| dev | `dev` | 8081 | 16:00 hằng ngày nếu có commit mới |
| staging | `staging` | 8082 | Khi merge |
| production | `main` | 8080 | Khi merge và owner duyệt |

Muốn deploy ngay: Actions › CI/CD › **Run workflow**, giữ nguyên nhánh `main`, chọn môi trường rồi bấm chạy. Nên thử `dev` trước. Job `deploy` xanh thì mở `http://<EC2_HOST>:8081`.

## Phần 3. Lỗi thường gặp

| Log báo | Nguyên nhân | Cách sửa |
|---|---|---|
| `Add the EC2_HOST variable` | Chưa có biến, hoặc tạo nhầm ở tab Secrets | Tạo ở tab **Variables** |
| `Load key ... error in libcrypto` | `EC2_SSH_KEY` bị chép thiếu hoặc sai định dạng | Chép lại toàn bộ file, gồm dòng BEGIN và END |
| `Host key verification failed` | `EC2_KNOWN_HOSTS` chỉ có IP, hoặc IP server đã đổi | Chép lại cả dòng ở bước 6 |
| `Permission denied (publickey)` | Khoá công khai trên server không khớp | Làm lại bước 5, rồi cập nhật `EC2_SSH_KEY` |
| `Connection timed out` ở bước rsync | Security group chưa mở cổng 22, hoặc sai IP | Kiểm tra bước 1 và `EC2_HOST` |
| `rsync: command not found` | Server chưa cài rsync | Cài theo bước 2 |
| `exit code 7` ở bước `Check that the new version is live` | Nginx không chạy, hoặc chưa nghe ở cổng đó | `sudo systemctl status nginx` |
| `exit code 28` ở bước `Check that the new version is live` | Security group chưa mở cổng web | Mở cổng theo bước 1 |
| Nginx báo `Address already in use` | Chương trình khác đang chiếm cổng | Xem bước 4 |

## Phần 4. Gợi ý chia slide

1. **Toàn cảnh:** dùng sơ đồ ở đầu tài liệu. Câu chốt: "GitHub gọi EC2, EC2 không gọi GitHub."
2. **Runner làm gì:** lấy code, test, build, rồi chỉ gửi `dist`. Câu chốt: "Server chỉ nhận thành phẩm, không giữ mã nguồn."
3. **Bốn điều kiện để kết nối:** dùng bảng bốn điều kiện và ví dụ giao hàng. Câu chốt: "Đọc lỗi là biết hỏng ở điều kiện nào."
4. **Hai cặp khoá:** dùng bảng hai chiều. Câu chốt: "Khoá riêng không bao giờ đi qua mạng."
5. **Một server, ba môi trường:** ba cổng, ba thư mục, một Nginx.
6. **Demo:** Run workflow cho `dev`, mở log từng bước, rồi mở trang web.

**Câu hỏi người xem hay hỏi**

- *Sao không để EC2 tự `git pull`?* Cũng được, nhưng khi đó server phải có quyền đọc repo, phải cài Node để build, và có thể chạy bản chưa qua test.
- *Mở cổng 22 cho mọi IP có an toàn không?* Tạm ổn cho demo vì chỉ đăng nhập được bằng khoá. Dự án thật nên tránh mở cổng này, ví dụ dùng AWS Systems Manager kết hợp OIDC, hoặc đặt self-hosted runner trong mạng riêng.
- *Production chung server với dev có sao không?* Demo thì được. Dự án thật nên tách server và khoá riêng, đồng thời dùng tên miền kèm HTTPS.
