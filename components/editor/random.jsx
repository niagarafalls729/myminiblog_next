import React, { useEffect, useState } from 'react';
import Button from '@/components/ui/Button';

// 1000 ~ 9999 사이의 4자리 숫자
const MIN = 1000;
const MAX = 9999;
const createRandomNumber = () =>
  Math.floor(Math.random() * (MAX - MIN + 1)) + MIN;

// ※ 현재 어디에서도 쓰지 않는 컴포넌트 (captcha 는 BaseCreate.jsx 에서 직접 만든다)
const RandomCHk = ({ outputVal }) => {
  // 처음 그릴 때 한 번만 숫자를 만든다.
  const [randomNumber] = useState(createRandomNumber);

  // 만든 숫자를 부모에게 알려준다.
  useEffect(() => {
    outputVal(randomNumber);
  }, [outputVal, randomNumber]);

  return (
    <div
      style={{
        width: '100%',
        maxWidth: '200px',
        margin: '0 auto',
      }}
    >
      <Button variant="primary" style={{ width: '100%', height: '100%' }}>
        {randomNumber}
      </Button>
    </div>
  );
};

export default RandomCHk;
