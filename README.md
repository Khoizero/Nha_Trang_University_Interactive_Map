🗺️ Bản Đồ Tương Tác Tra Cứu Phòng Học - Trường Đại Học Nha Trang (NTU Map)

 <!-- Hãy thay thế link ảnh trên bằng ảnh chụp màn hình dự án của bạn -->

NTU Map là một ứng dụng web bản đồ tương tác giúp sinh viên, giảng viên và khách tham quan dễ dàng định vị các tòa nhà, tra cứu phòng học và xem hình ảnh thực tế tại khuôn viên Trường Đại học Nha Trang (Nha Trang University).

✨ Tính năng nổi bật

📍 Định vị tòa nhà trên bản đồ: Hiển thị trực quan toàn bộ khuôn viên trường với các điểm đánh dấu (marker) chính xác cho từng tòa nhà, giảng đường, thư viện và khu hành chính.

🔍 Tìm kiếm thông minh:

Tìm kiếm nhanh theo tên tòa nhà (VD: Giảng đường G6, Nhà đa năng, Thư viện...).

Tra cứu chính xác vị trí phòng học (VD: G6.201, G4.105...) và tự động khoanh vùng tòa nhà chứa phòng học đó.

🖼️ Thư viện hình ảnh thực tế: Khi chọn một tòa nhà, hệ thống sẽ hiển thị thông tin chi tiết kèm theo hình ảnh thực tế giúp người dùng dễ dàng nhận diện khi di chuyển.

📱 Giao diện thân thiện (Responsive): Tối ưu hóa trải nghiệm trên cả máy tính và điện thoại di động.

🛠️ Công nghệ sử dụng

(Bạn có thể chỉnh sửa lại danh sách này cho đúng với công nghệ thực tế của dự án)

Frontend: HTML5, CSS3, JavaScript (hoặc ReactJS / VueJS)

Thư viện Bản đồ: Leaflet.js / Mapbox / Google Maps API

UI Framework: Tailwind CSS / Bootstrap

Backend / Database: Node.js, Firebase / JSON Data (lưu trữ tọa độ và thông tin phòng học)

🚀 Hướng dẫn cài đặt và chạy dự án

Để chạy dự án trên máy cá nhân (local), hãy làm theo các bước sau:

Clone repository này về máy:

git clone https://github.com/<ten-tai-khoan-cua-ban>/ntu-interactive-map.git

Di chuyển vào thư mục dự án:

cd ntu-interactive-map

Cài đặt các gói phụ thuộc (nếu dùng Node.js):

npm install

Khởi chạy dự án:

npm start

(Hoặc mở trực tiếp file index.html bằng trình duyệt / Live Server nếu dự án chỉ dùng HTML/CSS/JS thuần).

📂 Cấu trúc thư mục

ntu-interactive-map/
├── assets/
│   ├── images/          # Chứa hình ảnh các tòa nhà của NTU
│   └── icons/           # Các icon marker trên bản đồ
├── data/
│   └── buildings.json   # Dữ liệu tọa độ, thông tin tòa nhà và danh sách phòng học
├── src/
│   ├── css/             # File định dạng giao diện
│   └── js/              # Mã nguồn xử lý bản đồ và tìm kiếm
├── index.html           # Trang chủ ứng dụng
└── README.md            # Tài liệu hướng dẫn dự án

📸 Hình ảnh giao diện (Screenshots)

Giao diện bản đồ chính

Chức năng tìm kiếm & xem ảnh tòa nhà





🤝 Đóng góp (Contributing)

Mọi đóng góp nhằm hoàn thiện dữ liệu phòng học và nâng cấp tính năng đều được hoan nghênh!

Fork dự án

Tạo nhánh mới (git checkout -b feature/AmazingFeature)

Commit thay đổi của bạn (git commit -m 'Add some AmazingFeature')

Push lên nhánh (git push origin feature/AmazingFeature)

Mở một Pull Request

👨‍💻 Tác giả

[Tên của bạn] - Sinh viên Khoa Công nghệ Thông tin - Trường Đại học Nha Trang

GitHub: @ten-tai-khoan-cua-ban

Email: emailcua@ntu.edu.vn

<p align="center">Thực hiện với ❤️ tại Trường Đại học Nha Trang</p>
