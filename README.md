<div align="center">
  <img src="assets/NTU_Banner.webp" alt="Trường Đại học Nha Trang — Nha Trang University" width="850" />

  <h1>NTU Interactive Map</h1>
  <p><strong>Xây dựng bản đồ tương tác nhằm tra cứu phòng học tại Trường Đại học Nha Trang</strong></p>
  <p>Tra cứu dễ dàng · Định hướng trực quan · Kết nối không gian học tập</p>
  <p>
    <img src="https://img.shields.io/badge/Leaflet-GIS-199900?style=flat-square&logo=leaflet&logoColor=white" alt="Leaflet" />
    <img src="https://img.shields.io/badge/ASP.NET_Core-512BD4?style=flat-square&logo=dotnet&logoColor=white" alt="ASP.NET Core" />
    <img src="https://img.shields.io/badge/SQL_Server-CC2927?style=flat-square" alt="SQL Server" />
    <img src="https://img.shields.io/badge/GeoJSON-WGS84-2471A3?style=flat-square" alt="GeoJSON" />
    <img src="https://img.shields.io/badge/GitHub_Pages-222222?style=flat-square&logo=github" alt="GitHub Pages" />
  </p>
  <h3><a href="https://khoizero.github.io/Nha_Trang_University_Interactive_Map/">🌐 Truy cập bản đồ trực tuyến</a></h3>
  <p><a href="#giới-thiệu">Giới thiệu</a> · <a href="#tính-năng">Tính năng</a> · <a href="#công-nghệ">Công nghệ</a> · <a href="#khởi-chạy">Khởi chạy</a></p>
</div>

---

## Giới thiệu

NTU Interactive Map là dự án ứng dụng hệ thống thông tin địa lý (GIS) vào việc tra cứu phòng học, công trình và định hướng di chuyển trong khuôn viên Trường Đại học Nha Trang. Dự án hướng đến sinh viên, giảng viên và khách tham quan, đặc biệt là những người lần đầu đến trường.

## Tính năng

| Chức năng | Mô tả |
| --- | --- |
| 🔎 Tra cứu | Tìm phòng học, tòa nhà và cổng trường theo tên hoặc mã. |
| 🗺️ Bản đồ tương tác | Phóng to, thu nhỏ, chọn công trình và lọc theo chức năng. |
| 🧭 Chỉ đường | Tìm tuyến đi bộ chính và tuyến thay thế khi phù hợp. |
| 📍 GPS | Sử dụng vị trí thiết bị khi người dùng cấp quyền. |
| 🌿 Dữ liệu không gian | Hiển thị đường nội bộ, ranh giới, thảm thực vật và cổng trường. |
| 🏫 Thông tin công trình | Hiển thị hình ảnh và danh sách phòng học theo dữ liệu hiện có. |
| 📱 Responsive | Giao diện thích ứng với máy tính và thiết bị di động. |

## Công nghệ

| Thành phần | Công nghệ |
| --- | --- |
| Frontend | HTML5, CSS3, JavaScript, Leaflet |
| Backend phát triển | ASP.NET Core |
| Cơ sở dữ liệu | Microsoft SQL Server / LocalDB |
| Xử lý GIS | ArcMap, GeoJSON, WGS 84 (EPSG:4326) |
| Định tuyến | Dijkstra với hàng đợi ưu tiên Min-Heap |
| Triển khai | GitHub Pages |

## Kiến trúc hệ thống

```mermaid
flowchart TD
    A[ArcMap] --> B[GeoJSON WGS 84]
    B --> C[SQL Server]
    C --> D[ASP.NET Core API]
    D --> E[Website local]
    D --> F[publish.ps1]
    F --> G[Website tĩnh và JSON]
    G --> H[GitHub Pages]
    H --> I[Trình duyệt người dùng]
```

Bản triển khai GitHub Pages sử dụng dữ liệu JSON tĩnh, không yêu cầu kết nối trực tiếp đến SQL Server trên máy người phát triển.

## Cấu trúc repository

```text
Nha_Trang_University_Interactive_Map/
├── assets/
│   └── NTU_Banner.webp
├── css/
│   └── map.css
├── js/
│   ├── app.js
│   └── routing.js
├── data/
│   ├── buildings.json
│   ├── boundary.json
│   ├── streets.json
│   ├── rooms.json
│   ├── vegetation.json
│   └── gates.json
├── photos/
├── background.jpg
├── favicon.png
├── index.html
└── README.md
```

## Khởi chạy

**Sử dụng trực tuyến:** mở [NTU Interactive Map](https://khoizero.github.io/Nha_Trang_University_Interactive_Map/).

**Chạy bản tĩnh trên máy:** cài Git và Python 3, sau đó chạy:

```bash
git clone https://github.com/Khoizero/Nha_Trang_University_Interactive_Map.git
cd Nha_Trang_University_Interactive_Map
python -m http.server 8000
```

Truy cập `http://localhost:8000`. GPS trên thiết bị có thể yêu cầu HTTPS hoặc localhost và quyền truy cập vị trí.

## Định hướng phát triển

- Bổ sung tọa độ cửa ra vào thực tế của từng công trình.
- Hoàn thiện mạng lưới đường đi bộ và các quy tắc tiếp cận đặc biệt.
- Cải thiện hiệu suất tải dữ liệu và trải nghiệm trên thiết bị di động.
- Cập nhật thông tin phòng học và công trình theo thực tế.

## Lưu ý

Đây là dự án học tập, không mặc nhiên đại diện cho hệ thống bản đồ chính thức của nhà trường. Tuyến đường và thời gian di chuyển mang tính tham khảo; các đoạn nối ước tính cần được kiểm chứng thực địa. Logo và hình ảnh nhận diện thuộc về chủ sở hữu tương ứng.

---

<div align="center">
  <strong>NTU Interactive Map</strong><br />
  Nha Trang University · GIS &amp; Web Mapping<br /><br />
  <a href="https://github.com/Khoizero/Nha_Trang_University_Interactive_Map">GitHub Repository</a>
</div>
