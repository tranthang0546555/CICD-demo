Trước tiên, vào máy bằng key `.pem`, EC2 Instance Connect hoặc SSM, rồi chạy các bước dưới đây. Cách này dùng được cho cả Amazon Linux 2 và 2023.

**1. Đặt password cho user**

```bash
sudo passwd ec2-user
```

**2. Bật password authentication**

```bash
sudo grep -rlE '^\s*PasswordAuthentication\s+no' /etc/ssh/sshd_config /etc/ssh/sshd_config.d 2>/dev/null \
  | xargs -r sudo sed -i -E 's/^\s*PasswordAuthentication\s+no/PasswordAuthentication yes/'
```

Lệnh này sửa cả các file trong `sshd_config.d/`, vì file ở đó có thể ghi đè file chính.

**3. Kiểm tra và reload**

```bash
sudo sshd -t && sudo systemctl reload sshd
sudo sshd -T | grep -i '^passwordauthentication'
```

Kết quả phải là `passwordauthentication yes`.

**4. Test từ máy bạn**

Giữ nguyên session cũ và mở terminal mới:

```bash
ssh -o PubkeyAuthentication=no -o PreferredAuthentications=password ec2-user@<PUBLIC_IP>
```

**5. Giữ config khi tạo AMI (tùy chọn)**

Khi launch instance mới từ AMI, cloud-init có thể tắt lại password. Để tránh việc này:

```bash
echo 'ssh_pwauth: true' | sudo tee /etc/cloud/cloud.cfg.d/99-ssh-password.cfg
```

**Nếu không vào được**

- **`Permission denied (publickey)`**: password auth chưa bật, xem lại kết quả `sshd -T` ở bước 3.
- **`Permission denied, please try again`**: sai password hoặc user, xem log bằng `sudo journalctl -u sshd -n 50`.
- **`Connection timed out`**: thường do Security Group chưa mở port 22 cho IP của bạn, hoặc do public IP, route hay NACL.

**Bảo mật:** port 22 mở ra internet bị bot dò password liên tục. Trong Security Group, chỉ cho phép IP của bạn (`x.x.x.x/32`), không để `0.0.0.0/0`, và đặt password dài, ngẫu nhiên. `ec2-user` mặc định có sudo không cần password, nên lộ password là mất quyền root. Nếu cấp cho người khác, hãy tạo user riêng không có sudo:

```bash
sudo useradd -m dev && sudo passwd dev
```

Nếu bạn chỉ muốn khỏi phải cầm file `.pem`, SSM Session Manager an toàn hơn: không cần password và cũng không cần mở port 22.
