import { Link } from 'react-router-dom'
import { ProductArt } from './ProductArt'
import editorialImage from '../assets/racket-editorial.png'
import type { Category } from '../types/shop'
export function CategoryCard({ category, index }: { category: Category; index: number }) {
  return (
    <Link
      className={`category-card category-${index}`}
      to={`/san-pham?category=${encodeURIComponent(category)}`}
    >
      {index === 0 ? <img className="category-photo" src={editorialImage} alt="" loading="lazy" /> : <ProductArt
        category={category}
        color={index === 1 ? '#eeeae0' : '#234d3b'}
        accent={index === 1 ? '#315445' : '#c8d6ac'}
      />}
      <div>
        <span>THE COURT ESSENTIALS</span>
        <h3>{category}</h3>
        <p>Khám phá bộ sưu tập</p>
      </div>
    </Link>
  )
}
