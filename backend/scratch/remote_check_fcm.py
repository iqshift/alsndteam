import paramiko
import json

def main():
    hostname = "169.58.32.137"
    port = 22
    username = "root"
    password = "t1E8UI2RYpjBpyC2C"

    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(hostname, port=port, username=username, password=password, timeout=15)

    # تشغيل سكربت node على السيرفر البعيد لقراءة الـ tokens
    node_cmd = "pm2 logs alsnd-backend --lines 100 --nostream"
    
    stdin, stdout, stderr = client.exec_command(node_cmd)
    output = stdout.read().decode('utf-8')
    err = stderr.read().decode('utf-8')

    with open("scratch/pm2_logs.txt", "w", encoding="utf-8") as f:
        f.write(output)
        if err:
            f.write("\n=== ERRORS ===\n")
            f.write(err)

    print("Logs written to scratch/pm2_logs.txt")
    client.close()

if __name__ == "__main__":
    main()
