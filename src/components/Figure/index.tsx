import React from 'react'

interface Props {
    src: string;
    caption: string;
}

export default function Figure({ src, caption }: Props) {
  return (
    <figure style={{ border: '1px solid #888', padding: 20 }}>
      <img src={src} alt={caption} />
      <figcaption>{`Figure: ${caption}`}</figcaption>
    </figure>
  )
}